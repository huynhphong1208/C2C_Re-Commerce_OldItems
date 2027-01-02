import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONDITIONS = ['NEW_TAG', 'LIKE_NEW', 'GOOD', 'FAIR', 'UPCYCLED'];
const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PAID_HELD',
  'SHIPPED',
  'DELIVERED',
  'DISPUTED',
  'COMPLETED',
  'RELEASED',
  'CANCELLED',
  'CANCELLED_REFUNDED',
  'REFUNDED',
  'PARTIAL_REFUND',
];
const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET = '+07:00';

/**
 * Bộ lọc chung cho mọi endpoint `/admin/analytics/*`
 * (`?from&to&categoryId&utmSource&province&condition`) + vài tham số riêng của từng endpoint.
 */
export class AnalyticsFilterDto {
  @IsOptional()
  @Matches(DATE_RE, { message: 'from phải có dạng YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @Matches(DATE_RE, { message: 'to phải có dạng YYYY-MM-DD' })
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  utmSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  province?: string;

  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

  // ---- tham số riêng ----
  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  granularity?: 'day' | 'week' | 'month';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sellerId?: number;

  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export type FilterKey = 'categoryId' | 'utmSource' | 'province' | 'condition';

export interface ResolvedFilter {
  /** inclusive */
  from: Date;
  /** exclusive */
  to: Date;
  categoryId?: number;
  utmSource?: string;
  province?: string;
  condition?: string;
}

function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00${VN_OFFSET}`);
}

/**
 * Chuẩn hóa bộ lọc. `omit` dùng cho cross-filter: biểu đồ nguồn của một bộ lọc
 * (vd. Geo-map ↔ province) bỏ qua chính bộ lọc đó để vẫn hiển thị đủ các giá trị còn lại.
 */
export function resolveFilter(
  dto: AnalyticsFilterDto,
  omit: FilterKey[] = [],
): ResolvedFilter {
  const now = new Date();
  const to = dto.to
    ? new Date(parseDay(dto.to).getTime() + DAY_MS)
    : new Date(now.getTime() + DAY_MS);
  const from = dto.from ? parseDay(dto.from) : new Date(to.getTime() - 180 * DAY_MS);
  const f: ResolvedFilter = { from, to };
  if (!omit.includes('categoryId') && dto.categoryId) f.categoryId = dto.categoryId;
  if (!omit.includes('utmSource') && dto.utmSource) f.utmSource = dto.utmSource;
  if (!omit.includes('province') && dto.province) f.province = dto.province;
  if (!omit.includes('condition') && dto.condition) f.condition = dto.condition;
  return f;
}

/** Quy đổi cột timestamp (UTC) sang giờ Việt Nam để gom theo ngày/giờ đúng múi giờ. */
export function local(col: string): Prisma.Sql {
  return Prisma.raw(`((${col}) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')`);
}

export const UTM_EXPR = (col: string) =>
  Prisma.raw(`COALESCE(NULLIF(${col}, ''), 'direct')`);

/**
 * Điều kiện WHERE cho bảng "Order" (alias `o`).
 * Đơn "đã thanh toán" = có bản ghi "Escrow" → các truy vấn doanh thu luôn JOIN "Escrow" e.
 */
export function orderConds(
  f: ResolvedFilter,
  opts: { omitDate?: boolean } = {},
): Prisma.Sql[] {
  const c: Prisma.Sql[] = [];
  if (!opts.omitDate) {
    c.push(Prisma.sql`o."createdAt" >= ${f.from}`);
    c.push(Prisma.sql`o."createdAt" < ${f.to}`);
  }
  if (f.utmSource) {
    c.push(Prisma.sql`${UTM_EXPR('o."utmSource"')} = ${f.utmSource}`);
  }
  if (f.province) c.push(Prisma.sql`o."province" = ${f.province}`);
  if (f.categoryId) {
    c.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "OrderItem" fi
      JOIN "Listing" fl ON fl.id = fi."listingId"
      JOIN "Category" fc ON fc.id = fl."categoryId"
      WHERE fi."orderId" = o.id AND (fc.id = ${f.categoryId} OR fc."parentId" = ${f.categoryId})
    )`);
  }
  if (f.condition) {
    c.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "OrderItem" gi
      JOIN "Listing" gl ON gl.id = gi."listingId"
      WHERE gi."orderId" = o.id AND gl."conditionGrade" = ${f.condition}::"ConditionGrade"
    )`);
  }
  return c;
}

export function whereSql(conds: Prisma.Sql[]): Prisma.Sql {
  return conds.length ? Prisma.sql`WHERE ${Prisma.join(conds, ' AND ')}` : Prisma.empty;
}

/** Chuyển BigInt/Decimal của kết quả $queryRaw thành number để JSON hóa được. */
export function clean<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => {
      if (typeof v === 'bigint') return Number(v);
      return v;
    }),
  );
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** Thống kê boxplot (râu 1.5×IQR, có outlier) – dùng cho biểu đồ SLA. */
export function boxStats(values: number[]) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) {
    return { n: 0, low: 0, q1: 0, median: 0, q3: 0, high: 0, outliers: [] as number[] };
  }
  const q1 = percentile(v, 0.25);
  const median = percentile(v, 0.5);
  const q3 = percentile(v, 0.75);
  const iqr = q3 - q1;
  const loFence = q1 - 1.5 * iqr;
  const hiFence = q3 + 1.5 * iqr;
  const inside = v.filter((x) => x >= loFence && x <= hiFence);
  const outliers = v.filter((x) => x < loFence || x > hiFence);
  return {
    n: v.length,
    low: inside[0] ?? v[0],
    q1,
    median,
    q3,
    high: inside[inside.length - 1] ?? v[v.length - 1],
    outliers: outliers.slice(0, 60),
  };
}
