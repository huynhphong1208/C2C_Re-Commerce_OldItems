import { PrismaClient } from '@prisma/client';
import { BR, PROVINCES, ProvinceInfo } from '@reloop/shared';

export const SEED_RANGE = {
  // Khung 6 tháng (01/07/2026 -> 30/12/2026)
  START: new Date('2026-07-01T00:00:00+07:00'),
  END: new Date('2026-12-30T23:59:59+07:00'),
} as const;

export const SEED_COUNTS = {
  TOTAL_USERS: 300,
  ACTIVE_SELLERS: 60,
  BAD_SELLERS: 3,
  TARGET_ORDERS: 1100,
  ACTIVE_LISTINGS: 330,
  OTHER_LISTINGS: 50,
  TARGET_EVENTS: 80000,
  LOGIN_LOGS: 6000,
  REFERRAL_CLICKS: 1500,
  BATCH_SIZE: 1000,
} as const;

export const UTM_SOURCES = [
  { source: 'facebook', medium: 'cpc', weight: 0.3, funnel: [0.55, 0.12, 0.55, 0.62] },
  { source: 'tiktok', medium: 'video', weight: 0.25, funnel: [0.6, 0.08, 0.5, 0.55] },
  { source: 'google', medium: 'organic', weight: 0.2, funnel: [0.7, 0.15, 0.6, 0.7] },
  { source: 'direct', medium: 'none', weight: 0.12, funnel: [0.65, 0.14, 0.58, 0.7] },
  { source: 'email', medium: 'newsletter', weight: 0.06, funnel: [0.75, 0.22, 0.65, 0.78] },
  { source: 'referral', medium: 'referral', weight: 0.07, funnel: [0.72, 0.2, 0.62, 0.75] },
] as const;

export const MONTH_SEASONALITY: Record<number, number> = {
  6: 0.7, // T7 (0-indexed)
  7: 0.8, // T8
  8: 0.95, // T9
  9: 1.05, // T10
  10: 1.25, // T11
  11: 1.4, // T12
};

export const PEAK_DATES: Array<{ month: number; day: number; mult: number; campaignSlug: string }> = [
  { month: 8, day: 9, mult: 2.8, campaignSlug: '9-9-sieu-sale' },
  { month: 9, day: 10, mult: 2.6, campaignSlug: '10-10-song-xanh' },
  { month: 10, day: 11, mult: 3.6, campaignSlug: '11-11-reloop-day' },
  { month: 10, day: 27, mult: 3.2, campaignSlug: 'black-friday-secondhand' },
  { month: 11, day: 12, mult: 3.8, campaignSlug: '12-12-don-tu' },
];

export function parseSeedArg(argv = process.argv.slice(2)): number {
  const match = argv.find((arg) => arg.startsWith('--seed='));
  if (!match) return 42;
  const parsed = Number(match.split('=')[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 42;
}

// Mulberry32 deterministic PRNG
export function createRng(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    float: (min: number, max: number) => min + next() * (max - min),
    bool: (prob: number) => next() < prob,
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    pickWeighted: <T>(items: readonly T[], weightOf: (item: T) => number): T => {
      const total = items.reduce((sum, item) => sum + weightOf(item), 0);
      let r = next() * total;
      for (const item of items) {
        r -= weightOf(item);
        if (r <= 0) return item;
      }
      return items[items.length - 1];
    },
    shuffle: <T>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

export type SeedRng = ReturnType<typeof createRng>;

export function pickProvince(rng: SeedRng): ProvinceInfo {
  return rng.pickWeighted(PROVINCES, (p) => p.weight);
}

export function stripVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(input: string): string {
  return stripVietnamese(input).replace(/\s+/g, '-').slice(0, 72);
}

export function haversineKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function calcShippingFee(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  weightG: number,
): { fee: number; distanceKm: number } {
  const distanceKm = haversineKm(from, to);
  const weightKg = Math.max(0.1, (weightG || 300) / 1000);
  const extraSteps = Math.ceil(Math.max(0, weightKg - 0.5) / 0.5);
  const zone =
    distanceKm <= BR.SHIPPING.LOCAL_KM
      ? 'LOCAL'
      : distanceKm <= BR.SHIPPING.REGION_KM
        ? 'REGION'
        : 'FAR';
  const fee = BR.SHIPPING.BASE[zone] + extraSteps * BR.SHIPPING.STEP_PER_500G[zone];
  return { fee, distanceKm };
}

export function calcProtectionFee(subtotal: number): number {
  const raw = Math.round(subtotal * BR.PROTECTION_FEE.RATE);
  return Math.min(BR.PROTECTION_FEE.MAX, Math.max(BR.PROTECTION_FEE.MIN, raw));
}

export function roundToThousand(v: number): number {
  return Math.max(10000, Math.round(v / 1000) * 1000);
}

export async function insertInChunks<T>(
  items: T[],
  chunkSize: number,
  fn: (chunk: T[]) => Promise<unknown>,
) {
  for (let i = 0; i < items.length; i += chunkSize) {
    await fn(items.slice(i, i + chunkSize));
  }
}

export async function cleanDatabase(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "EmailLog",
      "BlogPost",
      "Event",
      "GreenPointTxn",
      "ReferralClick",
      "Referral",
      "VoucherUsage",
      "Voucher",
      "Campaign",
      "Notification",
      "Review",
      "Message",
      "Conversation",
      "Offer",
      "DisputeEvidence",
      "Dispute",
      "LedgerEntry",
      "Escrow",
      "Shipment",
      "OrderStatusHistory",
      "OrderItem",
      "Order",
      "Payment",
      "CartItem",
      "ListingImage",
      "Listing",
      "Brand",
      "Category",
      "RecyclePoint",
      "Withdrawal",
      "Wallet",
      "AuditLog",
      "LoginLog",
      "Address",
      "User"
    RESTART IDENTITY CASCADE;
  `);
}

export function randomDateBetween(rng: SeedRng, start: Date, end: Date): Date {
  const ms = start.getTime() + Math.floor(rng.next() * Math.max(1, end.getTime() - start.getTime()));
  return new Date(ms);
}

// Khung sinh thời gian đơn hàng có xu hướng mùa vụ (T7 thấp -> T12 cao) + đỉnh sale + giờ cao điểm 20h–23h
export function pickSeasonalOrderDate(rng: SeedRng): Date {
  const totalDays = Math.floor(
    (SEED_RANGE.END.getTime() - SEED_RANGE.START.getTime()) / (24 * 60 * 60 * 1000),
  );
  const days: Array<{ dayOffset: number; weight: number }> = [];
  for (let i = 0; i <= totalDays; i++) {
    const d = new Date(SEED_RANGE.START.getTime() + i * 24 * 60 * 60 * 1000);
    const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    const month = vn.getUTCMonth();
    const day = vn.getUTCDate();
    const dow = vn.getUTCDay();
    let w = MONTH_SEASONALITY[month] ?? 1;
    if (dow === 0 || dow === 5 || dow === 6) w *= 1.18;
    const peak = PEAK_DATES.find((p) => p.month === month && p.day === day);
    if (peak) w *= peak.mult;
    days.push({ dayOffset: i, weight: w });
  }
  const chosen = rng.pickWeighted(days, (d) => d.weight);
  const base = new Date(SEED_RANGE.START.getTime() + chosen.dayOffset * 24 * 60 * 60 * 1000);

  // Giờ cao điểm: 45% rơi vào 20h-23h
  const hour = rng.bool(0.45)
    ? rng.int(20, 23)
    : rng.bool(0.8)
      ? rng.int(9, 19)
      : rng.int(0, 8);
  const minute = rng.int(0, 59);
  const second = rng.int(0, 59);
  const res = new Date(base.getTime() + ((hour * 60 + minute) * 60 + second) * 1000);
  if (res > SEED_RANGE.END) {
    return new Date(SEED_RANGE.END.getTime() - rng.int(60, 7200) * 1000);
  }
  return res;
}

