import { Prisma, PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';
import {
  SEED_COUNTS,
  SeedRng,
  UTM_SOURCES,
  insertInChunks,
  pickSeasonalOrderDate,
} from './config';
import { SeededListing } from './listings';
import { SeededPurchaseOrder } from './orders';

export async function seedBigEvents(
  prisma: PrismaClient,
  rng: SeedRng,
  allListings: SeededListing[],
  purchaseOrders: SeededPurchaseOrder[],
) {
  const events: Prisma.EventCreateManyInput[] = [];
  const listingIds = allListings.map((l) => l.id);

  // 1. Tạo chuỗi phễu đầy đủ cho từng đơn đã thanh toán (đảm bảo purchase khớp orderId thật)
  for (const po of purchaseOrders) {
    const sid = `sess-ord-${po.orderId}`;
    const t0 = po.createdAt.getTime();
    const ipHash = crypto.createHash('sha256').update(`ip-${po.buyerId}`).digest('hex').slice(0, 24);
    const base = {
      sessionId: sid,
      userId: po.buyerId,
      utmSource: po.utmSource,
      utmMedium: po.utmMedium,
      utmCampaign: po.utmCampaign || null,
      deviceType: po.deviceType,
      ipHash,
    };

    events.push(
      { ...base, name: 'page_view', pageUrl: '/', createdAt: new Date(t0 - 240000) },
      { ...base, name: 'product_view', listingId: po.listingId, pageUrl: `/san-pham/${po.listingId}`, value: po.total, createdAt: new Date(t0 - 180000) },
      { ...base, name: 'add_to_cart', listingId: po.listingId, pageUrl: `/san-pham/${po.listingId}`, value: po.total, createdAt: new Date(t0 - 120000) },
      { ...base, name: 'begin_checkout', pageUrl: '/gio-hang', value: po.total, createdAt: new Date(t0 - 60000) },
      { ...base, name: 'purchase', orderId: po.orderId, pageUrl: '/thanh-toan/ket-qua', value: po.total, createdAt: new Date(t0) },
    );
  }

  // 2. Sinh các phiên duyệt web rơi rớt dọc phễu để đạt ~80.000 events
  let sessIdx = 1;
  while (events.length < SEED_COUNTS.TARGET_EVENTS) {
    const utm = rng.pickWeighted(UTM_SOURCES, (u) => u.weight);
    const [pView, pCart, pCheckout] = utm.funnel;
    const t0 = pickSeasonalOrderDate(rng).getTime();
    const deviceType = rng.pickWeighted(
      ['mobile', 'desktop', 'tablet'] as const,
      (d) => (d === 'mobile' ? 0.68 : d === 'desktop' ? 0.27 : 0.05),
    );
    const sid = `sess-b-${sessIdx++}`;
    const ipHash = crypto.createHash('sha256').update(`anon-${sessIdx % 4500}`).digest('hex').slice(0, 24);
    const base = {
      sessionId: sid,
      userId: null,
      utmSource: utm.source,
      utmMedium: utm.medium,
      utmCampaign: utm.source === 'direct' ? null : `${utm.source}_2026`,
      deviceType,
      ipHash,
    };

    events.push({ ...base, name: 'page_view', pageUrl: '/', createdAt: new Date(t0) });

    if (rng.bool(0.35)) {
      events.push({ ...base, name: 'search', pageUrl: '/tim-kiem?q=jean', createdAt: new Date(t0 + 15000) });
    }

    if (rng.bool(pView)) {
      const views = rng.int(1, 3);
      let lastListing = listingIds[0];
      for (let v = 0; v < views; v++) {
        lastListing = rng.pick(listingIds);
        events.push({
          ...base,
          name: 'product_view',
          listingId: lastListing,
          pageUrl: `/san-pham/${lastListing}`,
          createdAt: new Date(t0 + (v + 1) * 35000),
        });
      }

      if (rng.bool(pCart)) {
        events.push({
          ...base,
          name: 'add_to_cart',
          listingId: lastListing,
          pageUrl: `/san-pham/${lastListing}`,
          createdAt: new Date(t0 + 160000),
        });
        if (rng.bool(pCheckout)) {
          events.push({
            ...base,
            name: 'begin_checkout',
            pageUrl: '/gio-hang',
            createdAt: new Date(t0 + 220000),
          });
        }
      }
    }
  }

  const trimmed = events.slice(0, SEED_COUNTS.TARGET_EVENTS);
  await insertInChunks(trimmed, 2000, (chunk) =>
    prisma.event.createMany({ data: chunk }),
  );

  console.log(`  [events] ${trimmed.length} events (~${sessIdx + purchaseOrders.length} sessions)`);
  return trimmed.length;
}

