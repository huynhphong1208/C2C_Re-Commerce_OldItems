import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AnalyticsFilterDto,
  FilterKey,
  ResolvedFilter,
  UTM_EXPR,
  boxStats,
  clean,
  local,
  orderConds,
  resolveFilter,
  whereSql,
} from './analytics.filters';

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 400;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Đơn tạo doanh thu sàn: đã giải ngân / hoàn tất / hoàn một phần. */
const REVENUE_STATUSES = Prisma.sql`o.status IN ('RELEASED', 'COMPLETED', 'PARTIAL_REFUND')`;
/** Đơn giao dịch thành công thật sự (dùng tính CO₂): loại hủy & hoàn tiền. */
const SUCCESS_STATUSES = Prisma.sql`o.status NOT IN ('PENDING_PAYMENT', 'CANCELLED', 'CANCELLED_REFUNDED', 'REFUNDED')`;

const FUNNEL_STEPS: Array<{ name: string; label: string }> = [
  { name: 'page_view', label: 'Xem trang' },
  { name: 'product_view', label: 'Xem sản phẩm' },
  { name: 'add_to_cart', label: 'Thêm vào giỏ' },
  { name: 'begin_checkout', label: 'Bắt đầu thanh toán' },
  { name: 'purchase', label: 'Mua hàng' },
];

/** Thứ tự tầng của trạng thái đơn – chỉ giữ chuyển tiếp đi "xuôi" để Sankey không bị vòng lặp. */
const STATUS_RANK: Record<string, number> = {
  PENDING_PAYMENT: 0,
  PAID_HELD: 1,
  CANCELLED: 2,
  CANCELLED_REFUNDED: 2,
  SHIPPED: 2,
  DELIVERED: 3,
  DISPUTED: 4,
  COMPLETED: 4,
  RELEASED: 5,
  REFUNDED: 5,
  PARTIAL_REFUND: 5,
};

function delta(cur: number, prev: number): number | null {
  if (!prev) return null;
  return ((cur - prev) / prev) * 100;
}

@Injectable()
export class AnalyticsService {
  private readonly cache = new Map<string, { exp: number; val: unknown }>();

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- cache
  private async cached<T>(
    name: string,
    dto: AnalyticsFilterDto,
    fn: () => Promise<T>,
  ): Promise<T> {
    const key = `${name}:${JSON.stringify(dto)}`;
    const hit = this.cache.get(key);
    const now = Date.now();
    if (hit && hit.exp > now) return hit.val as T;
    const val = clean(await fn());
    if (this.cache.size >= CACHE_MAX) {
      for (const [k, v] of this.cache) if (v.exp <= now) this.cache.delete(k);
      if (this.cache.size >= CACHE_MAX) this.cache.clear();
    }
    this.cache.set(key, { exp: now + CACHE_TTL_MS, val });
    return val;
  }

  private q<T = any>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.$queryRaw<T[]>(sql);
  }

  // ----------------------------------------------------------------- meta
  async meta() {
    return this.cached('meta', {}, async () => {
      const [range] = await this.q<{ min: string | null; max: string | null }>(Prisma.sql`
        SELECT to_char(${local('MIN("createdAt")')}, 'YYYY-MM-DD') AS min,
               to_char(${local('MAX("createdAt")')}, 'YYYY-MM-DD') AS max
        FROM "Order"`);
      const categories = await this.prisma.category.findMany({
        select: { id: true, name: true, parentId: true },
        orderBy: [{ parentId: 'asc' }, { name: 'asc' }],
      });
      const utm = await this.q<{ source: string }>(Prisma.sql`
        SELECT DISTINCT ${UTM_EXPR('"utmSource"')} AS source FROM "Order" ORDER BY 1`);
      return {
        minDate: range?.min ?? null,
        maxDate: range?.max ?? null,
        categories,
        utmSources: utm.map((u) => u.source),
      };
    });
  }

  // ----------------------------------------------------------------- KPIs
  private async kpiPeriod(f: ResolvedFilter) {
    const conds = orderConds(f);
    const [row] = await this.q<{
      orders: number;
      gmv: number;
      revenue: number;
      held: number;
    }>(Prisma.sql`
      SELECT COUNT(*)::int AS orders,
             COALESCE(SUM(o.subtotal), 0)::float8 AS gmv,
             COALESCE(SUM(o.commission + o."protectionFee") FILTER (WHERE ${REVENUE_STATUSES}), 0)::float8 AS revenue,
             COALESCE(SUM(e."amountHeld") FILTER (WHERE e.status = 'HELD'), 0)::float8 AS held
      FROM "Order" o
      JOIN "Escrow" e ON e."orderId" = o.id
      ${whereSql(conds)}`);
    const [co2] = await this.q<{ co2: number }>(Prisma.sql`
      SELECT COALESCE(SUM(l."co2SavedKg"), 0)::float8 AS co2
      FROM "Order" o
      JOIN "Escrow" e ON e."orderId" = o.id
      JOIN "OrderItem" oi ON oi."orderId" = o.id
      JOIN "Listing" l ON l.id = oi."listingId"
      ${whereSql([...conds, SUCCESS_STATUSES])}`);
    const orders = row?.orders ?? 0;
    const gmv = row?.gmv ?? 0;
    return {
      orders,
      gmv,
      revenue: row?.revenue ?? 0,
      held: row?.held ?? 0,
      aov: orders ? gmv / orders : 0,
      co2: co2?.co2 ?? 0,
    };
  }

  async kpis(dto: AnalyticsFilterDto) {
    return this.cached('kpis', dto, async () => {
      const f = resolveFilter(dto);
      const span = f.to.getTime() - f.from.getTime();
      const prevF: ResolvedFilter = { ...f, from: new Date(f.from.getTime() - span), to: f.from };
      const conds = orderConds(f);

      const [cur, prev, weekly, co2Weekly] = await Promise.all([
        this.kpiPeriod(f),
        this.kpiPeriod(prevF),
        this.q<{ period: string; orders: number; gmv: number; revenue: number; held: number }>(Prisma.sql`
          SELECT to_char(date_trunc('week', ${local('o."createdAt"')}), 'YYYY-MM-DD') AS period,
                 COUNT(*)::int AS orders,
                 COALESCE(SUM(o.subtotal), 0)::float8 AS gmv,
                 COALESCE(SUM(o.commission + o."protectionFee") FILTER (WHERE ${REVENUE_STATUSES}), 0)::float8 AS revenue,
                 COALESCE(SUM(e."amountHeld"), 0)::float8 AS held
          FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
          ${whereSql(conds)}
          GROUP BY 1 ORDER BY 1`),
        this.q<{ period: string; co2: number }>(Prisma.sql`
          SELECT to_char(date_trunc('week', ${local('o."createdAt"')}), 'YYYY-MM-DD') AS period,
                 COALESCE(SUM(l."co2SavedKg"), 0)::float8 AS co2
          FROM "Order" o
          JOIN "Escrow" e ON e."orderId" = o.id
          JOIN "OrderItem" oi ON oi."orderId" = o.id
          JOIN "Listing" l ON l.id = oi."listingId"
          ${whereSql([...conds, SUCCESS_STATUSES])}
          GROUP BY 1 ORDER BY 1`),
      ]);

      const co2Map = new Map(co2Weekly.map((r) => [r.period, r.co2]));
      const kpi = (cur: number, prev: number, spark: number[]) => ({
        value: cur,
        prev,
        delta: delta(cur, prev),
        spark,
      });

      return {
        period: {
          from: f.from.toISOString(),
          to: f.to.toISOString(),
          prevFrom: prevF.from.toISOString(),
          prevTo: prevF.to.toISOString(),
        },
        gmv: kpi(cur.gmv, prev.gmv, weekly.map((w) => w.gmv)),
        revenue: kpi(cur.revenue, prev.revenue, weekly.map((w) => w.revenue)),
        escrowHeld: kpi(cur.held, prev.held, weekly.map((w) => w.held)),
        orders: kpi(cur.orders, prev.orders, weekly.map((w) => w.orders)),
        aov: kpi(
          cur.aov,
          prev.aov,
          weekly.map((w) => (w.orders ? w.gmv / w.orders : 0)),
        ),
        co2: kpi(cur.co2, prev.co2, weekly.map((w) => co2Map.get(w.period) ?? 0)),
      };
    });
  }

  // -------------------------------------------------------- revenue series
  async revenueSeries(dto: AnalyticsFilterDto) {
    return this.cached('revenue-series', dto, async () => {
      const f = resolveFilter(dto);
      const gran = dto.granularity ?? 'week';
      const rows = await this.q<{
        period: string;
        gmv: number;
        revenue: number;
        orders: number;
      }>(Prisma.sql`
        SELECT to_char(date_trunc(${Prisma.raw(`'${gran}'`)}, ${local('o."createdAt"')}), 'YYYY-MM-DD') AS period,
               COALESCE(SUM(o.subtotal), 0)::float8 AS gmv,
               COALESCE(SUM(o.commission + o."protectionFee") FILTER (WHERE ${REVENUE_STATUSES}), 0)::float8 AS revenue,
               COUNT(*)::int AS orders
        FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
        ${whereSql(orderConds(f))}
        GROUP BY 1 ORDER BY 1`);

      let prevGmv = 0;
      const enriched = rows.map((r, i) => {
        const gmvDelta = i > 0 && prevGmv > 0 ? ((r.gmv - prevGmv) / prevGmv) * 100 : null;
        prevGmv = r.gmv;
        return {
          ...r,
          aov: r.orders ? r.gmv / r.orders : 0,
          gmvDelta,
        };
      });
      return { granularity: gran, rows: enriched };
    });
  }

  // ------------------------------------------------------------------ geo
  async geo(dto: AnalyticsFilterDto) {
    return this.cached('geo', dto, async () => {
      const f = resolveFilter(dto, ['province']);
      const span = f.to.getTime() - f.from.getTime();
      const prevF: ResolvedFilter = {
        ...f,
        from: new Date(f.from.getTime() - span),
        to: f.from,
      };
      const [curRows, prevRows] = await Promise.all([
        this.q<{ name: string; orders: number; gmv: number; revenue: number }>(Prisma.sql`
          SELECT o.province AS name,
                 COUNT(*)::int AS orders,
                 COALESCE(SUM(o.subtotal), 0)::float8 AS gmv,
                 COALESCE(SUM(o.commission + o."protectionFee") FILTER (WHERE ${REVENUE_STATUSES}), 0)::float8 AS revenue
          FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
          ${whereSql(orderConds(f))}
          GROUP BY o.province ORDER BY gmv DESC`),
        this.q<{ name: string; gmv: number }>(Prisma.sql`
          SELECT o.province AS name, COALESCE(SUM(o.subtotal), 0)::float8 AS gmv
          FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
          ${whereSql(orderConds(prevF))}
          GROUP BY o.province`),
      ]);
      const prevMap = new Map(prevRows.map((p) => [p.name, p.gmv]));
      const rows = curRows.map((r) => {
        const prevGmv = prevMap.get(r.name) ?? 0;
        return {
          ...r,
          aov: r.orders ? r.gmv / r.orders : 0,
          gmvDelta: delta(r.gmv, prevGmv),
        };
      });
      return { rows };
    });
  }

  // -------------------------------------------------------- category tree
  async categoryTree(dto: AnalyticsFilterDto) {
    return this.cached('category-tree', dto, async () => {
      const f = resolveFilter(dto, ['categoryId']);
      const rows = await this.q<{
        parentId: number;
        parentName: string;
        categoryId: number;
        categoryName: string;
        orders: number;
        gmv: number;
      }>(Prisma.sql`
        SELECT COALESCE(p.id, c.id) AS "parentId",
               COALESCE(p.name, c.name) AS "parentName",
               c.id AS "categoryId",
               c.name AS "categoryName",
               COUNT(DISTINCT o.id)::int AS orders,
               COALESCE(SUM(oi."priceSnapshot"), 0)::float8 AS gmv
        FROM "Order" o
        JOIN "Escrow" e ON e."orderId" = o.id
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        JOIN "Listing" l ON l.id = oi."listingId"
        JOIN "Category" c ON c.id = l."categoryId"
        LEFT JOIN "Category" p ON p.id = c."parentId"
        ${whereSql(orderConds(f))}
        GROUP BY 1, 2, 3, 4`);

      const parents = new Map<
        number,
        { id: number; name: string; value: number; orders: number; children: any[] }
      >();
      for (const r of rows) {
        let p = parents.get(r.parentId);
        if (!p) {
          p = { id: r.parentId, name: r.parentName, value: 0, orders: 0, children: [] };
          parents.set(r.parentId, p);
        }
        p.value += r.gmv;
        p.orders += r.orders;
        p.children.push({
          id: r.categoryId,
          name: r.categoryId === r.parentId ? `${r.categoryName} (chung)` : r.categoryName,
          value: r.gmv,
          orders: r.orders,
        });
      }
      const tree = [...parents.values()].sort((a, b) => b.value - a.value);
      return { tree, total: tree.reduce((s, p) => s + p.value, 0) };
    });
  }

  /** Drill-down cấp 3: sản phẩm bán ra trong danh mục/bộ lọc hiện tại. */
  async drillProducts(dto: AnalyticsFilterDto) {
    return this.cached('drill-products', dto, async () => {
      const f = resolveFilter(dto);
      const conds = orderConds(f);
      if (f.categoryId) {
        conds.push(Prisma.sql`(c.id = ${f.categoryId} OR c."parentId" = ${f.categoryId})`);
      }
      const rows = await this.q(Prisma.sql`
        SELECT l.id AS "listingId", l.slug, l.title, oi."priceSnapshot" AS price,
               l."conditionGrade"::text AS condition, c.name AS category,
               o.code AS "orderCode", o.province, o."createdAt",
               u.username AS seller
        FROM "Order" o
        JOIN "Escrow" e ON e."orderId" = o.id
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        JOIN "Listing" l ON l.id = oi."listingId"
        JOIN "Category" c ON c.id = l."categoryId"
        JOIN "User" u ON u.id = o."sellerId"
        ${whereSql(conds)}
        ORDER BY oi."priceSnapshot" DESC, o."createdAt" DESC
        LIMIT 20`);
      return { rows };
    });
  }

  // ---------------------------------------------------------------- funnel
  async funnel(dto: AnalyticsFilterDto) {
    return this.cached('funnel', dto, async () => {
      const f = resolveFilter(dto, ['utmSource']);
      const conds: Prisma.Sql[] = [
        Prisma.sql`"createdAt" >= ${f.from}`,
        Prisma.sql`"createdAt" < ${f.to}`,
        Prisma.sql`name IN (${Prisma.join(FUNNEL_STEPS.map((s) => s.name))})`,
      ];
      if (dto.utmSource) conds.push(Prisma.sql`${UTM_EXPR('"utmSource"')} = ${dto.utmSource}`);
      const rows = await this.q<{ name: string; sessions: number }>(Prisma.sql`
        SELECT name, COUNT(DISTINCT "sessionId")::int AS sessions
        FROM "Event" ${whereSql(conds)} GROUP BY name`);
      const map = new Map(rows.map((r) => [r.name, r.sessions]));
      const first = map.get(FUNNEL_STEPS[0].name) ?? 0;
      let prev = first;
      const steps = FUNNEL_STEPS.map((s, i) => {
        const sessions = map.get(s.name) ?? 0;
        const step = {
          name: s.name,
          label: s.label,
          sessions,
          rateFromStart: first ? (sessions / first) * 100 : 0,
          rateFromPrev: i === 0 ? 100 : prev ? (sessions / prev) * 100 : 0,
        };
        prev = sessions;
        return step;
      });
      return { steps };
    });
  }

  // ------------------------------------------------------------------- utm
  async utm(dto: AnalyticsFilterDto) {
    return this.cached('utm', dto, async () => {
      const f = resolveFilter(dto, ['utmSource']);
      const [sessions, orders, campaignSessions, campaignOrders] = await Promise.all([
        this.q<{ source: string; sessions: number }>(Prisma.sql`
          SELECT ${UTM_EXPR('"utmSource"')} AS source, COUNT(DISTINCT "sessionId")::int AS sessions
          FROM "Event" WHERE "createdAt" >= ${f.from} AND "createdAt" < ${f.to}
          GROUP BY 1`),
        this.q<{ source: string; orders: number; revenue: number }>(Prisma.sql`
          SELECT ${UTM_EXPR('o."utmSource"')} AS source,
                 COUNT(*)::int AS orders, COALESCE(SUM(o.subtotal), 0)::float8 AS revenue
          FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
          ${whereSql(orderConds(f))} GROUP BY 1`),
        this.q<{ source: string; campaign: string; sessions: number }>(Prisma.sql`
          SELECT ${UTM_EXPR('"utmSource"')} AS source,
                 COALESCE(NULLIF("utmCampaign", ''), '(none)') AS campaign,
                 COUNT(DISTINCT "sessionId")::int AS sessions
          FROM "Event" WHERE "createdAt" >= ${f.from} AND "createdAt" < ${f.to}
          GROUP BY 1, 2`),
        this.q<{ source: string; campaign: string; orders: number; revenue: number }>(Prisma.sql`
          SELECT ${UTM_EXPR('o."utmSource"')} AS source,
                 COALESCE(NULLIF(o."utmCampaign", ''), '(none)') AS campaign,
                 COUNT(*)::int AS orders, COALESCE(SUM(o.subtotal), 0)::float8 AS revenue
          FROM "Order" o JOIN "Escrow" e ON e."orderId" = o.id
          ${whereSql(orderConds(f))} GROUP BY 1, 2`),
      ]);

      const merged = new Map<string, { source: string; sessions: number; orders: number; revenue: number }>();
      for (const s of sessions) merged.set(s.source, { source: s.source, sessions: s.sessions, orders: 0, revenue: 0 });
      for (const o of orders) {
        const m = merged.get(o.source) ?? { source: o.source, sessions: 0, orders: 0, revenue: 0 };
        m.orders = o.orders;
        m.revenue = o.revenue;
        merged.set(o.source, m);
      }
      const rows = [...merged.values()]
        .map((r) => ({
          ...r,
          cr: r.sessions ? (r.orders / r.sessions) * 100 : 0,
          aov: r.orders ? r.revenue / r.orders : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue);

      const cm = new Map<string, any>();
      for (const s of campaignSessions) {
        cm.set(`${s.source}|${s.campaign}`, { source: s.source, campaign: s.campaign, sessions: s.sessions, orders: 0, revenue: 0 });
      }
      for (const o of campaignOrders) {
        const k = `${o.source}|${o.campaign}`;
        const m = cm.get(k) ?? { source: o.source, campaign: o.campaign, sessions: 0, orders: 0, revenue: 0 };
        m.orders = o.orders;
        m.revenue = o.revenue;
        cm.set(k, m);
      }
      const campaigns = [...cm.values()]
        .map((r) => ({ ...r, cr: r.sessions ? (r.orders / r.sessions) * 100 : 0 }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 12);

      return { rows, campaigns };
    });
  }

  // ------------------------------------------------------------ escrow flow
  async escrowFlow(dto: AnalyticsFilterDto) {
    return this.cached('escrow-flow', dto, async () => {
      const f = resolveFilter(dto);
      const rows = await this.q<{ source: string; target: string; value: number }>(Prisma.sql`
        SELECT h."fromStatus"::text AS source, h."toStatus"::text AS target, COUNT(*)::int AS value
        FROM "OrderStatusHistory" h
        JOIN "Order" o ON o.id = h."orderId"
        ${whereSql([...orderConds(f), Prisma.sql`h."fromStatus" IS NOT NULL`])}
        GROUP BY 1, 2`);
      const links = rows.filter(
        (r) => (STATUS_RANK[r.target] ?? 0) > (STATUS_RANK[r.source] ?? 0),
      );
      const nodes = [...new Set(links.flatMap((l) => [l.source, l.target]))];
      return { nodes, links };
    });
  }

  // --------------------------------------------------------- escrow balance
  async escrowBalance(dto: AnalyticsFilterDto) {
    return this.cached('escrow-balance', dto, async () => {
      const f = resolveFilter(dto);
      const conds = orderConds(f, { omitDate: true });
      const from = Prisma.sql`FROM "LedgerEntry" le
        JOIN "Escrow" e ON e.id = le."escrowId"
        JOIN "Order" o ON o.id = e."orderId"`;
      // Các cột gom: vào ký quỹ, giải ngân, hoàn tiền (tách phần hoàn của PART_)
      const agg = Prisma.sql`
        COALESCE(SUM(le.credit) FILTER (WHERE le.account = 'ESCROW_HOLDING' AND le."txnGroup" LIKE 'HOLD!_%' ESCAPE '!'), 0)::float8 AS held_in,
        COALESCE(SUM(le.debit) FILTER (WHERE le.account = 'ESCROW_HOLDING' AND le."txnGroup" LIKE 'REL!_%' ESCAPE '!'), 0)::float8 AS rel_out,
        COALESCE(SUM(le.debit) FILTER (WHERE le.account = 'ESCROW_HOLDING' AND le."txnGroup" LIKE 'REF!_%' ESCAPE '!'), 0)::float8 AS ref_out,
        COALESCE(SUM(le.debit) FILTER (WHERE le.account = 'ESCROW_HOLDING' AND le."txnGroup" LIKE 'PART!_%' ESCAPE '!'), 0)::float8 AS part_out,
        COALESCE(SUM(le.credit) FILTER (WHERE le.account = 'BUYER_WALLET' AND le."txnGroup" LIKE 'PART!_%' ESCAPE '!'), 0)::float8 AS part_refund`;

      type Agg = { held_in: number; rel_out: number; ref_out: number; part_out: number; part_refund: number };
      const toFlows = (a: Agg) => ({
        heldIn: a.held_in,
        released: a.rel_out + a.part_out - a.part_refund,
        refunded: a.ref_out + a.part_refund,
      });

      const [opening] = await this.q<Agg>(Prisma.sql`
        SELECT ${agg} ${from}
        ${whereSql([...conds, Prisma.sql`le."createdAt" < ${f.from}`])}`);
      const daily = await this.q<Agg & { day: string }>(Prisma.sql`
        SELECT to_char(date_trunc('day', ${local('le."createdAt"')}), 'YYYY-MM-DD') AS day, ${agg}
        ${from}
        ${whereSql([...conds, Prisma.sql`le."createdAt" >= ${f.from}`, Prisma.sql`le."createdAt" < ${f.to}`])}
        GROUP BY 1 ORDER BY 1`);

      const o = toFlows(opening ?? { held_in: 0, rel_out: 0, ref_out: 0, part_out: 0, part_refund: 0 });
      let cumIn = o.heldIn;
      let cumRel = o.released;
      let cumRef = o.refunded;
      const rows = daily.map((d) => {
        const fl = toFlows(d);
        cumIn += fl.heldIn;
        cumRel += fl.released;
        cumRef += fl.refunded;
        return {
          day: d.day,
          heldIn: fl.heldIn,
          released: fl.released,
          refunded: fl.refunded,
          // Số dư đang giữ = tổng đã vào - đã giải ngân - đã hoàn
          balance: cumIn - cumRel - cumRef,
          cumReleased: cumRel,
          cumRefunded: cumRef,
        };
      });
      return { rows };
    });
  }

  // ------------------------------------------------------------------- sla
  async sla(dto: AnalyticsFilterDto) {
    return this.cached('sla', dto, async () => {
      const f = resolveFilter(dto);
      const rows = await this.q<{
        paid: Date | null;
        shipped: Date | null;
        delivered: Date | null;
        released: Date | null;
      }>(Prisma.sql`
        SELECT MIN(h."createdAt") FILTER (WHERE h."toStatus" = 'PAID_HELD') AS paid,
               MIN(h."createdAt") FILTER (WHERE h."toStatus" = 'SHIPPED') AS shipped,
               MIN(h."createdAt") FILTER (WHERE h."toStatus" = 'DELIVERED') AS delivered,
               MIN(h."createdAt") FILTER (WHERE h."toStatus" = 'RELEASED') AS released
        FROM "Order" o JOIN "OrderStatusHistory" h ON h."orderId" = o.id
        ${whereSql(orderConds(f))}
        GROUP BY o.id`);

      const hours = (a: Date | null, b: Date | null) =>
        a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000 : NaN;
      const metrics = [
        { key: 'paid_shipped', label: 'Thanh toán → Gửi hàng', slaHours: 48, values: rows.map((r) => hours(r.paid, r.shipped)) },
        { key: 'shipped_delivered', label: 'Gửi hàng → Giao tới', slaHours: null, values: rows.map((r) => hours(r.shipped, r.delivered)) },
        { key: 'paid_released', label: 'Thanh toán → Giải ngân', slaHours: null, values: rows.map((r) => hours(r.paid, r.released)) },
      ];
      return {
        metrics: metrics.map((m) => ({
          key: m.key,
          label: m.label,
          slaHours: m.slaHours,
          ...boxStats(m.values),
        })),
      };
    });
  }

  // ----------------------------------------------------------- seller risk
  async sellerRisk(dto: AnalyticsFilterDto) {
    return this.cached('seller-risk', dto, async () => {
      const f = resolveFilter(dto);
      const rows = await this.q<{
        sellerId: number;
        username: string;
        fullName: string;
        orders: number;
        gmv: number;
        disputes: number;
        reputation: number;
      }>(Prisma.sql`
        SELECT u.id AS "sellerId", u.username, u."fullName",
               COUNT(DISTINCT o.id)::int AS orders,
               COALESCE(SUM(o.subtotal), 0)::float8 AS gmv,
               COUNT(DISTINCT d.id)::int AS disputes,
               u."reputationScore"::float8 AS reputation
        FROM "Order" o
        JOIN "Escrow" e ON e."orderId" = o.id
        JOIN "User" u ON u.id = o."sellerId"
        LEFT JOIN "Dispute" d ON d."orderId" = o.id
        ${whereSql(orderConds(f))}
        GROUP BY u.id
        HAVING COUNT(DISTINCT o.id) >= 3
        ORDER BY orders DESC
        LIMIT 150`);
      const sellers = rows.map((r) => {
        const disputeRate = r.orders ? (r.disputes / r.orders) * 100 : 0;
        return {
          ...r,
          disputeRate,
          risk: disputeRate >= 8 ? 'HIGH' : disputeRate >= 4 ? 'MEDIUM' : 'LOW',
        };
      });
      return { threshold: { high: 8, medium: 4 }, sellers };
    });
  }

  // ------------------------------------------------------------- security
  async securityPayments(dto: AnalyticsFilterDto) {
    return this.cached('security-payments', dto, async () => {
      const f = resolveFilter(dto);
      const range = Prisma.sql`"createdAt" >= ${f.from} AND "createdAt" < ${f.to}`;
      const [daily, reasons] = await Promise.all([
        this.q<{ day: string; total: number; failed: number; badSig: number }>(Prisma.sql`
          SELECT to_char(date_trunc('day', ${local('"createdAt"')}), 'YYYY-MM-DD') AS day,
                 COUNT(*)::int AS total,
                 COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed,
                 COUNT(*) FILTER (WHERE "signatureValid" = false)::int AS "badSig"
          FROM "Payment" WHERE ${range} GROUP BY 1 ORDER BY 1`),
        this.q<{ reason: string; count: number }>(Prisma.sql`
          SELECT COALESCE("failureReason", 'UNKNOWN') AS reason, COUNT(*)::int AS count
          FROM "Payment" WHERE status = 'FAILED' AND ${range}
          GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
      ]);
      const total = daily.reduce((s, d) => s + d.total, 0);
      const failed = daily.reduce((s, d) => s + d.failed, 0);
      const badSig = daily.reduce((s, d) => s + d.badSig, 0);
      return {
        threshold: 5,
        summary: {
          total,
          failed,
          badSig,
          failRate: total ? (failed / total) * 100 : 0,
        },
        daily: daily.map((d) => ({ ...d, failRate: d.total ? (d.failed / d.total) * 100 : 0 })),
        reasons,
      };
    });
  }

  async securityLogins(dto: AnalyticsFilterDto) {
    return this.cached('security-logins', dto, async () => {
      const f = resolveFilter(dto);
      const range = Prisma.sql`"createdAt" >= ${f.from} AND "createdAt" < ${f.to}`;
      const hourExpr = Prisma.sql`EXTRACT(HOUR FROM ${local('"createdAt"')})`;

      const [heat, ips, bursts, night] = await Promise.all([
        this.q<{ dow: number; hour: number; failed: number }>(Prisma.sql`
          SELECT EXTRACT(DOW FROM ${local('"createdAt"')})::int AS dow,
                 ${hourExpr}::int AS hour, COUNT(*)::int AS failed
          FROM "LoginLog" WHERE success = false AND ${range} GROUP BY 1, 2`),
        this.q<any>(Prisma.sql`
          SELECT ip, COUNT(*)::int AS total,
                 COUNT(*) FILTER (WHERE success = false)::int AS failed,
                 COUNT(DISTINCT email)::int AS emails,
                 MIN("createdAt") AS "firstAt", MAX("createdAt") AS "lastAt"
          FROM "LoginLog" WHERE ${range}
          GROUP BY ip
          HAVING COUNT(*) FILTER (WHERE success = false) >= 8
          ORDER BY failed DESC LIMIT 15`),
        this.q<{ ip: string; burst: number }>(Prisma.sql`
          SELECT ip, MAX(cnt)::int AS burst FROM (
            SELECT ip, COUNT(*) FILTER (WHERE success = false) AS cnt
            FROM "LoginLog" WHERE ${range}
            GROUP BY ip, date_bin('10 minutes', "createdAt", TIMESTAMP '2000-01-01')
          ) t GROUP BY ip`),
        this.q<any>(Prisma.sql`
          SELECT subnet, ips::int, logins::int, successes::int FROM (
            SELECT split_part(ip, '.', 1) || '.' || split_part(ip, '.', 2) || '.' || split_part(ip, '.', 3) || '.x' AS subnet,
                   COUNT(DISTINCT ip) AS ips,
                   COUNT(*) AS total,
                   COUNT(*) FILTER (WHERE ${hourExpr} BETWEEN 2 AND 4) AS logins,
                   COUNT(*) FILTER (WHERE ${hourExpr} BETWEEN 2 AND 4 AND success = true) AS successes
            FROM "LoginLog" WHERE ${range}
            GROUP BY 1
          ) s WHERE logins >= 5 AND logins >= 0.9 * total
          ORDER BY logins DESC LIMIT 8`),
      ]);

      const burstMap = new Map(bursts.map((b) => [b.ip, b.burst]));
      const topIps = ips.map((r: any) => {
        const burst = burstMap.get(r.ip) ?? 0;
        return {
          ...r,
          burst,
          failRate: r.total ? (r.failed / r.total) * 100 : 0,
          flag: burst >= 20 || r.failed >= 40 ? 'BRUTE_FORCE' : 'SUSPICIOUS',
        };
      });
      const totalFailed = heat.reduce((s, h) => s + h.failed, 0);
      return { heat, totalFailed, topIps, nightSubnets: night };
    });
  }

  async securityCancellations(dto: AnalyticsFilterDto) {
    return this.cached('security-cancellations', dto, async () => {
      const f = resolveFilter(dto);
      const daily = await this.q<{ day: string; total: number; cancelled: number }>(Prisma.sql`
        SELECT to_char(date_trunc('day', ${local('o."createdAt"')}), 'YYYY-MM-DD') AS day,
               COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE o.status IN ('CANCELLED', 'CANCELLED_REFUNDED'))::int AS cancelled
        FROM "Order" o ${whereSql(orderConds(f))}
        GROUP BY 1 ORDER BY 1`);
      const rows = daily.map((d) => ({ ...d, rate: d.total ? (d.cancelled / d.total) * 100 : 0 }));
      const rates = rows.map((r) => r.rate);
      const mean = rates.length ? rates.reduce((s, x) => s + x, 0) / rates.length : 0;
      const std = rates.length
        ? Math.sqrt(rates.reduce((s, x) => s + (x - mean) ** 2, 0) / rates.length)
        : 0;
      const threshold = mean + 2 * std;
      return {
        mean,
        std,
        threshold,
        rows: rows.map((r) => ({ ...r, anomaly: r.total >= 3 && r.rate > threshold })),
      };
    });
  }

  async securityReferralFraud(dto: AnalyticsFilterDto) {
    return this.cached('security-referral-fraud', dto, async () => {
      const f = resolveFilter(dto);
      const range = Prisma.sql`"createdAt" >= ${f.from} AND "createdAt" < ${f.to}`;
      const rows = await this.q<any>(Prisma.sql`
        WITH clicks AS (
          SELECT "referrerId", COUNT(*)::int AS clicks, COUNT(DISTINCT "ipHash")::int AS ips
          FROM "ReferralClick" WHERE ${range} GROUP BY 1
        ), perip AS (
          SELECT "referrerId", MAX(c)::int AS "maxPerIp" FROM (
            SELECT "referrerId", "ipHash", COUNT(*) AS c FROM "ReferralClick" WHERE ${range} GROUP BY 1, 2
          ) t GROUP BY 1
        ), refs AS (
          SELECT "referrerId", COUNT(*)::int AS registered,
                 COUNT(*) FILTER (WHERE status = 'CONVERTED')::int AS converted,
                 COUNT(*) FILTER (WHERE status = 'REJECTED')::int AS rejected
          FROM "Referral" WHERE ${range} GROUP BY 1
        )
        SELECT c."referrerId", u.username, u."fullName", c.clicks, c.ips, p."maxPerIp",
               COALESCE(r.registered, 0)::int AS registered,
               COALESCE(r.converted, 0)::int AS converted,
               COALESCE(r.rejected, 0)::int AS rejected
        FROM clicks c
        JOIN perip p ON p."referrerId" = c."referrerId"
        JOIN "User" u ON u.id = c."referrerId"
        LEFT JOIN refs r ON r."referrerId" = c."referrerId"
        ORDER BY c.clicks DESC LIMIT 30`);
      const referrers = rows.map((r: any) => {
        const clicksPerIp = r.ips ? r.clicks / r.ips : 0;
        const cr = r.clicks ? (r.converted / r.clicks) * 100 : 0;
        let flag: 'DANGER' | 'WARN' | 'OK' = 'OK';
        let reason = '';
        if (r.clicks >= 30 && (clicksPerIp >= 5 || r.maxPerIp >= 20)) {
          flag = 'DANGER';
          reason = `Click ảo: ${r.clicks} click từ chỉ ${r.ips} IP`;
        } else if (r.clicks >= 30 && r.converted === 0) {
          flag = 'WARN';
          reason = 'Nhiều click nhưng 0 chuyển đổi';
        }
        return { ...r, clicksPerIp, cr, flag, reason };
      });
      return { referrers };
    });
  }

  // ---------------------------------------------------------- drill orders
  async drillOrders(dto: AnalyticsFilterDto) {
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 10;
    return this.cached('drill-orders', dto, async () => {
      const f = resolveFilter(dto);
      const conds = orderConds(f);
      if (dto.sellerId) conds.push(Prisma.sql`o."sellerId" = ${dto.sellerId}`);
      if (dto.status) conds.push(Prisma.sql`o.status = ${dto.status}::"OrderStatus"`);
      const where = whereSql(conds);
      const joinEscrow =
        dto.status === 'CANCELLED' || dto.status === 'PENDING_PAYMENT'
          ? Prisma.sql`LEFT JOIN "Escrow" e ON e."orderId" = o.id`
          : Prisma.sql`JOIN "Escrow" e ON e."orderId" = o.id`;
      const [count] = await this.q<{ total: number }>(Prisma.sql`
        SELECT COUNT(*)::int AS total FROM "Order" o ${joinEscrow} ${where}`);
      const data = await this.q(Prisma.sql`
        SELECT o.id, o.code, o.status::text AS status, o.subtotal, o.total, o.province,
               ${UTM_EXPR('o."utmSource"')} AS "utmSource", o."createdAt",
               b.username AS buyer, s.username AS seller
        FROM "Order" o
        ${joinEscrow}
        JOIN "User" b ON b.id = o."buyerId"
        JOIN "User" s ON s.id = o."sellerId"
        ${where}
        ORDER BY o."createdAt" DESC
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);
      return { data, meta: { page, pageSize, total: count?.total ?? 0 } };
    });
  }
}

// Giữ tham chiếu kiểu cho các nơi khác
export type { FilterKey };
export { DAY_MS };
