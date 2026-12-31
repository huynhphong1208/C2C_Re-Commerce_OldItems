import { PrismaClient, ReferralStatus } from '@prisma/client';
import * as crypto from 'crypto';
import {
  SEED_COUNTS,
  SEED_RANGE,
  SeedRng,
  insertInChunks,
  randomDateBetween,
} from './config';
import { SeededUser } from './users';

export async function seedBigSecurity(
  prisma: PrismaClient,
  rng: SeedRng,
  users: SeededUser[],
  buyers: SeededUser[],
  extraAuditRows: any[],
) {
  // 1. LoginLogs (~6.000 dòng, ~3% bất thường: 3 IP brute-force + đăng nhập 2–4h sáng IP lạ)
  const loginLogs: any[] = [];
  const normalIps = Array.from({ length: 120 }, (_, i) => `113.160.${(i % 20) + 1}.${(i * 3) % 250 + 1}`);
  const bruteIps = ['45.134.26.91', '185.220.101.44', '103.75.184.19'];
  const uas = [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
    'Mozilla/5.0 (Linux; Android 14) Chrome/129.0.0.0 Mobile',
  ];

  // 3 đợt brute-force (mỗi IP ~70–100 lần sai trong 10 phút)
  for (const ip of bruteIps) {
    const start = randomDateBetween(
      rng,
      new Date('2026-10-01T00:00:00+07:00'),
      new Date('2026-12-28T00:00:00+07:00'),
    );
    const count = rng.int(65, 110);
    const target = rng.pick(users);
    for (let i = 0; i < count; i++) {
      loginLogs.push({
        userId: target.id,
        email: target.email,
        ip,
        userAgent: 'python-requests/2.31.0',
        success: false,
        reason: i >= 5 ? 'LOCKED' : 'WRONG_PASSWORD',
        createdAt: new Date(start.getTime() + i * rng.int(3, 8) * 1000),
      });
    }
  }

  // Các đăng nhập bình thường + ~1.5% bất thường khung 2–4h sáng
  while (loginLogs.length < SEED_COUNTS.LOGIN_LOGS) {
    const user = rng.pick(users);
    const isNightAnomaly = rng.bool(0.015);
    const d = randomDateBetween(rng, SEED_RANGE.START, SEED_RANGE.END);
    if (isNightAnomaly) {
      d.setUTCHours(19 + rng.int(0, 2)); // 02:00 - 04:59 GMT+7
    }
    const success = isNightAnomaly ? rng.bool(0.2) : rng.bool(0.95);
    loginLogs.push({
      userId: user.id,
      email: user.email,
      ip: isNightAnomaly ? `91.198.174.${rng.int(10, 240)}` : rng.pick(normalIps),
      userAgent: rng.pick(uas),
      success,
      reason: success ? 'OK' : 'WRONG_PASSWORD',
      createdAt: d,
    });
  }

  await insertInChunks(loginLogs, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.loginLog.createMany({ data: chunk }),
  );

  // 2. Referrals & ReferralClicks (2 referrer gian lận click ảo: nhiều click / 1 IP, CR = 0)
  const fraudReferrers = buyers.slice(0, 2);
  const normalReferrers = buyers.slice(2, 22);
  const clickRows: any[] = [];

  for (const ref of fraudReferrers) {
    const spamIpHash = crypto.createHash('sha256').update(`fraud-ip-${ref.id}`).digest('hex').slice(0, 24);
    for (let i = 0; i < 220; i++) {
      clickRows.push({
        referrerId: ref.id,
        ipHash: spamIpHash,
        userAgent: 'HeadlessChrome/128.0',
        fingerprint: `fp-spam-${ref.id}`,
        createdAt: randomDateBetween(rng, new Date('2026-11-01T00:00:00+07:00'), SEED_RANGE.END),
      });
    }
  }

  while (clickRows.length < SEED_COUNTS.REFERRAL_CLICKS) {
    const ref = rng.pick(normalReferrers);
    clickRows.push({
      referrerId: ref.id,
      ipHash: crypto.createHash('sha256').update(`ref-ip-${rng.int(1, 1400)}`).digest('hex').slice(0, 24),
      userAgent: rng.pick(uas),
      fingerprint: `fp-${rng.int(1, 1200)}`,
      createdAt: randomDateBetween(rng, SEED_RANGE.START, SEED_RANGE.END),
    });
  }

  await insertInChunks(clickRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.referralClick.createMany({ data: chunk }),
  );

  const referralRows: any[] = [];
  const usedReferees = new Set<number>();
  const refereePool = buyers.slice(25, 110);
  for (const referee of refereePool) {
    if (usedReferees.has(referee.id)) continue;
    usedReferees.add(referee.id);
    const referrer = rng.pick(normalReferrers);
    const status = rng.pickWeighted(
      [ReferralStatus.CONVERTED, ReferralStatus.REGISTERED, ReferralStatus.REJECTED] as const,
      (s) => (s === 'CONVERTED' ? 0.52 : s === 'REGISTERED' ? 0.4 : 0.08),
    );
    const createdAt = randomDateBetween(rng, SEED_RANGE.START, SEED_RANGE.END);
    referralRows.push({
      referrerId: referrer.id,
      refereeId: referee.id,
      status,
      rewardedAt: status === ReferralStatus.CONVERTED ? new Date(createdAt.getTime() + 48 * 3600 * 1000) : null,
      createdAt,
    });
  }
  await prisma.referral.createMany({ data: referralRows });

  // 3. AuditLogs (~150+)
  const auditRows = [...extraAuditRows];
  for (let i = 0; i < 60; i++) {
    const actor = rng.pick(users.slice(0, 10));
    auditRows.push({
      actorId: actor.id,
      action: rng.pick(['LOGIN', 'VERIFY_PHONE', 'LEDGER_RECONCILE', 'UPDATE_FEE']),
      entity: 'System',
      entityId: String(actor.id),
      after: { note: 'Seeded operational audit log' },
      ip: rng.pick(normalIps),
      createdAt: randomDateBetween(rng, SEED_RANGE.START, SEED_RANGE.END),
    });
  }
  await insertInChunks(auditRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.auditLog.createMany({ data: chunk }),
  );

  console.log(
    `  [security] ${loginLogs.length} loginLogs, ${clickRows.length} referralClicks, ${referralRows.length} referrals, ${auditRows.length} auditLogs`,
  );
}

