import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

const CONDITION_MULTIPLIER: Record<string, number> = {
  NEW_TAG: 1.0,
  LIKE_NEW: 0.85,
  GOOD: 0.7,
  FAIR: 0.5,
  UPCYCLED: 0.9,
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function cosineSim(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [, v] of a) normA += v * v;
  for (const [k, v] of b) {
    normB += v * v;
    const av = a.get(k);
    if (av !== undefined) dot += av * v;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

@Injectable()
export class RecommendService implements OnModuleInit {
  private readonly logger = new Logger(RecommendService.name);
  private readonly similarCache = new Map<number, number[]>();

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.rebuildSimilarityCache().catch((err) => {
      this.logger.warn(`Could not build similarity cache on boot: ${err?.message}`);
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async rebuildSimilarityCache() {
    const listings = await this.prisma.listing.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        searchText: true,
        categoryId: true,
        brandId: true,
        conditionGrade: true,
        price: true,
      },
      take: 600,
    });

    if (listings.length === 0) return;

    // Document frequency (TF-IDF)
    const df = new Map<string, number>();
    const docTokens = new Map<number, string[]>();
    let maxPrice = 1;
    for (const l of listings) {
      if (l.price > maxPrice) maxPrice = l.price;
      const tokens = [
        ...tokenize(l.searchText),
        `__cat_${l.categoryId}`,
        l.brandId ? `__brand_${l.brandId}` : '',
        `__cond_${l.conditionGrade}`,
      ].filter(Boolean);
      docTokens.set(l.id, tokens);
      for (const uniqueTok of new Set(tokens)) {
        df.set(uniqueTok, (df.get(uniqueTok) ?? 0) + 1);
      }
    }

    const N = listings.length;
    const vectors = new Map<number, Map<string, number>>();
    for (const l of listings) {
      const vec = new Map<string, number>();
      const tokens = docTokens.get(l.id) ?? [];
      for (const tok of tokens) {
        const tf = 1 / Math.max(1, tokens.length);
        const idf = Math.log((N + 1) / ((df.get(tok) ?? 0) + 1)) + 1;
        const boost = tok.startsWith('__cat_') ? 2.2 : tok.startsWith('__brand_') ? 1.6 : 1;
        vec.set(tok, (vec.get(tok) ?? 0) + tf * idf * boost);
      }
      vec.set('__price__', (l.price / maxPrice) * 0.5);
      vectors.set(l.id, vec);
    }

    this.similarCache.clear();
    for (const l of listings) {
      const vA = vectors.get(l.id)!;
      const scored: Array<{ id: number; score: number }> = [];
      for (const other of listings) {
        if (other.id === l.id) continue;
        scored.push({ id: other.id, score: cosineSim(vA, vectors.get(other.id)!) });
      }
      scored.sort((a, b) => b.score - a.score);
      this.similarCache.set(
        l.id,
        scored.slice(0, 12).map((s) => s.id),
      );
    }
    this.logger.log(`Rebuilt TF-IDF similarity cache for ${listings.length} listings`);
  }

  async getSimilar(listingId: number, limit = 8) {
    let ids = this.similarCache.get(listingId);
    if (!ids || ids.length === 0) {
      const current = await this.prisma.listing.findUnique({
        where: { id: listingId },
        select: { categoryId: true },
      });
      if (!current) return { data: [] };
      const fallback = await this.prisma.listing.findMany({
        where: {
          status: 'ACTIVE',
          categoryId: current.categoryId,
          id: { not: listingId },
        },
        orderBy: { viewCount: 'desc' },
        take: limit,
        select: { id: true },
      });
      ids = fallback.map((f) => f.id);
    }

    const picked = ids.slice(0, limit);
    if (picked.length === 0) return { data: [] };

    const items = await this.prisma.listing.findMany({
      where: { id: { in: picked }, status: 'ACTIVE' },
      include: {
        images: { orderBy: { position: 'asc' }, take: 1 },
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
      },
    });
    const map = new Map(items.map((i) => [i.id, i]));
    return {
      data: picked.map((id) => map.get(id)).filter(Boolean),
    };
  }

  async getAlsoViewed(listingId: number, limit = 8) {
    const sessions = await this.prisma.event.findMany({
      where: { name: 'product_view', listingId },
      select: { sessionId: true },
      distinct: ['sessionId'],
      take: 200,
    });
    const sessionIds = sessions.map((s) => s.sessionId);
    if (sessionIds.length === 0) return { data: [] };

    const coViews = await this.prisma.event.groupBy({
      by: ['listingId'],
      where: {
        name: 'product_view',
        sessionId: { in: sessionIds },
        listingId: { not: listingId },
      },
      _count: { _all: true },
      orderBy: { _count: { listingId: 'desc' } },
      take: limit,
    });

    const ids = coViews
      .map((c) => c.listingId)
      .filter((id): id is number => id !== null);
    if (ids.length === 0) return { data: [] };

    const items = await this.prisma.listing.findMany({
      where: { id: { in: ids }, status: 'ACTIVE' },
      include: {
        images: { orderBy: { position: 'asc' }, take: 1 },
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
      },
    });
    const map = new Map(items.map((i) => [i.id, i]));
    return {
      data: ids.map((id) => map.get(id)).filter(Boolean),
    };
  }

  async getForYou(userId?: number, limit = 8) {
    if (userId) {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const events = await this.prisma.event.findMany({
        where: {
          userId,
          name: 'product_view',
          listingId: { not: null },
          createdAt: { gte: since },
        },
        select: { listingId: true },
        orderBy: { createdAt: 'desc' },
        take: 40,
      });

      const viewedIds = Array.from(
        new Set(events.map((e) => e.listingId).filter((id): id is number => id !== null)),
      );

      if (viewedIds.length > 0) {
        const viewedListings = await this.prisma.listing.findMany({
          where: { id: { in: viewedIds } },
          select: { categoryId: true },
        });
        const catIds = Array.from(new Set(viewedListings.map((l) => l.categoryId)));
        const items = await this.prisma.listing.findMany({
          where: {
            status: 'ACTIVE',
            categoryId: { in: catIds },
            id: { notIn: viewedIds },
          },
          include: {
            images: { orderBy: { position: 'asc' }, take: 1 },
            category: { select: { id: true, name: true, slug: true } },
            brand: { select: { id: true, name: true, slug: true } },
          },
          orderBy: { viewCount: 'desc' },
          take: limit,
        });
        if (items.length >= 4) {
          return { data: items, meta: { mode: 'personalized' } };
        }
      }
    }

    const popular = await this.prisma.listing.findMany({
      where: { status: 'ACTIVE' },
      include: {
        images: { orderBy: { position: 'asc' }, take: 1 },
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { viewCount: 'desc' },
      take: limit,
    });

    return { data: popular, meta: { mode: 'popular' } };
  }

  async suggestPrice(input: {
    categoryId: number;
    brandId?: number;
    conditionGrade: string;
    originalPrice?: number;
  }) {
    const since = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
    const hs = CONDITION_MULTIPLIER[input.conditionGrade] ?? 0.7;

    let pool: Array<{ price: number }> = [];
    if (input.brandId) {
      pool = await this.prisma.listing.findMany({
        where: {
          status: 'SOLD',
          categoryId: input.categoryId,
          brandId: input.brandId,
          createdAt: { gte: since },
        },
        select: { price: true },
      });
    }

    if (pool.length < 5) {
      pool = await this.prisma.listing.findMany({
        where: {
          status: 'SOLD',
          categoryId: input.categoryId,
          createdAt: { gte: since },
        },
        select: { price: true },
      });
    }

    const roundK = (v: number) => Math.max(10000, Math.round(v / 5000) * 5000);

    if (pool.length === 0) {
      const base = input.originalPrice ? input.originalPrice * 0.45 : 250000;
      const mid = roundK(base * hs);
      return {
        data: {
          low: roundK(mid * 0.8),
          mid,
          high: roundK(mid * 1.25),
          sampleSize: 0,
          source: input.originalPrice ? 'original_price_formula' : 'default_estimate',
        },
      };
    }

    const sorted = pool.map((p) => p.price).sort((a, b) => a - b);
    const p25 = quantile(sorted, 0.25);
    const median = quantile(sorted, 0.5);
    const p75 = quantile(sorted, 0.75);

    return {
      data: {
        low: roundK(p25 * hs),
        mid: roundK(median * hs),
        high: roundK(p75 * hs),
        sampleSize: pool.length,
        source: 'historical_sold_pool',
      },
    };
  }
}
