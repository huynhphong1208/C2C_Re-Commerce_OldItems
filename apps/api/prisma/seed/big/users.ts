import { fakerVI } from '@faker-js/faker';
import { KycStatus, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  SEED_COUNTS,
  SEED_RANGE,
  SeedRng,
  insertInChunks,
  pickProvince,
  randomDateBetween,
  stripVietnamese,
} from './config';

export interface SeededUser {
  id: number;
  email: string;
  username: string;
  fullName: string;
  phone: string;
  province: string;
  lat: number;
  lng: number;
  role: Role;
  kycStatus: KycStatus;
  createdAt: Date;
  isSeller: boolean;
  isBadSeller: boolean;
  referralCode: string;
  address: {
    id: number;
    receiverName: string;
    phone: string;
    province: string;
    street: string;
    lat: number;
    lng: number;
  };
}

export async function seedBigUsers(prisma: PrismaClient, rng: SeedRng) {
  const passwordHash = await bcrypt.hash('Reloop@123', 10);

  const defaults: Array<{
    email: string;
    fullName: string;
    username: string;
    role: Role;
    kycStatus: KycStatus;
    phoneVerified: boolean;
    phone: string;
    province: string;
    lat: number;
    lng: number;
    referralCode: string;
    street: string;
    createdAt: Date;
  }> = [
    {
      email: 'admin@reloop.vn',
      fullName: 'Quản trị viên ReLoop',
      username: 'admin',
      role: Role.ADMIN,
      kycStatus: KycStatus.VERIFIED,
      phoneVerified: true,
      phone: '0900000001',
      province: 'TP. Hồ Chí Minh',
      lat: 10.7769,
      lng: 106.7009,
      referralCode: 'RLADMIN1',
      street: '1 Nguyễn Huệ',
      createdAt: new Date('2026-06-15T08:00:00+07:00'),
    },
    {
      email: 'mod@reloop.vn',
      fullName: 'Kiểm duyệt viên ReLoop',
      username: 'moderator',
      role: Role.MODERATOR,
      kycStatus: KycStatus.VERIFIED,
      phoneVerified: true,
      phone: '0900000002',
      province: 'TP. Hồ Chí Minh',
      lat: 10.7825,
      lng: 106.6953,
      referralCode: 'RLMOD001',
      street: '20 Lê Lợi',
      createdAt: new Date('2026-06-18T08:00:00+07:00'),
    },
    {
      email: 'seller1@reloop.vn',
      fullName: 'Nguyễn Minh An (Shop AnVintage)',
      username: 'seller1',
      role: Role.USER,
      kycStatus: KycStatus.VERIFIED,
      phoneVerified: true,
      phone: '0900000011',
      province: 'TP. Hồ Chí Minh',
      lat: 10.7626,
      lng: 106.6602,
      referralCode: 'RLSELL01',
      street: '45 Nguyễn Đình Chiểu',
      createdAt: new Date('2026-06-20T09:00:00+07:00'),
    },
    {
      email: 'seller2@reloop.vn',
      fullName: 'Trần Thảo Vy (Vy Upcycle)',
      username: 'seller2',
      role: Role.USER,
      kycStatus: KycStatus.VERIFIED,
      phoneVerified: true,
      phone: '0900000012',
      province: 'Hà Nội',
      lat: 21.0285,
      lng: 105.8542,
      referralCode: 'RLSELL02',
      street: '18 Tràng Tiền',
      createdAt: new Date('2026-06-22T09:00:00+07:00'),
    },
    {
      email: 'buyer1@reloop.vn',
      fullName: 'Lê Hoàng Phúc',
      username: 'buyer1',
      role: Role.USER,
      kycStatus: KycStatus.NONE,
      phoneVerified: true,
      phone: '0900000021',
      province: 'TP. Hồ Chí Minh',
      lat: 10.8231,
      lng: 106.6297,
      referralCode: 'RLBUY001',
      street: '120 Nguyễn Huệ',
      createdAt: new Date('2026-07-02T10:00:00+07:00'),
    },
    {
      email: 'buyer2@reloop.vn',
      fullName: 'Phạm Gia Hân',
      username: 'buyer2',
      role: Role.USER,
      kycStatus: KycStatus.NONE,
      phoneVerified: false,
      phone: '0900000022',
      province: 'Đà Nẵng',
      lat: 16.0544,
      lng: 108.2022,
      referralCode: 'RLBUY002',
      street: '55 Bạch Đằng',
      createdAt: new Date('2026-07-05T10:00:00+07:00'),
    },
  ];

  const userRows: any[] = defaults.map((d) => ({
    email: d.email,
    passwordHash,
    fullName: d.fullName,
    username: d.username,
    phone: d.phone,
    phoneVerified: d.phoneVerified,
    kycStatus: d.kycStatus,
    role: d.role,
    province: d.province,
    lat: d.lat,
    lng: d.lng,
    referralCode: d.referralCode,
    reputationScore: 5,
    createdAt: d.createdAt,
  }));

  const usedEmails = new Set(defaults.map((d) => d.email));
  const usedUsernames = new Set(defaults.map((d) => d.username));
  const extraCount = SEED_COUNTS.TOTAL_USERS - defaults.length;
  const userStreets: string[] = defaults.map((d) => d.street);

  for (let i = 0; i < extraCount; i++) {
    const prov = pickProvince(rng);
    const fullName = fakerVI.person.fullName();
    const baseUser = stripVietnamese(fullName).replace(/\s+/g, '') || `user${i}`;
    let username = `${baseUser.slice(0, 14)}${i + 1}`;
    while (usedUsernames.has(username)) username = `${username}x`;
    usedUsernames.add(username);

    let email = `${username}@reloop.vn`;
    while (usedEmails.has(email)) email = `${username}${rng.int(1, 99)}@reloop.vn`;
    usedEmails.add(email);

    const kycStatus: KycStatus = rng.bool(0.25)
      ? KycStatus.VERIFIED
      : rng.bool(0.1)
        ? KycStatus.PENDING
        : KycStatus.NONE;

    const jitterLat = Number((prov.lat + rng.float(-0.08, 0.08)).toFixed(4));
    const jitterLng = Number((prov.lng + rng.float(-0.08, 0.08)).toFixed(4));
    const createdAt = randomDateBetween(rng, SEED_RANGE.START, new Date(SEED_RANGE.END.getTime() - 2 * 24 * 60 * 60 * 1000));
    const phone = `0${rng.pick(['3', '5', '7', '8', '9'])}${String(rng.int(10000000, 99999999))}`;
    const refCode = `RL${String(i + 100).padStart(4, '0')}${String.fromCharCode(65 + (i % 26))}`;

    userRows.push({
      email,
      passwordHash,
      fullName,
      username,
      phone,
      phoneVerified: rng.bool(0.72),
      kycStatus,
      role: Role.USER,
      province: prov.name,
      lat: jitterLat,
      lng: jitterLng,
      referralCode: refCode,
      reputationScore: Number(rng.float(4.3, 5).toFixed(2)),
      createdAt,
    });
    userStreets.push(`${rng.int(1, 350)} ${fakerVI.location.street()}`);
  }

  await insertInChunks(userRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.user.createMany({ data: chunk }),
  );

  const createdUsers = await prisma.user.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      phone: true,
      province: true,
      lat: true,
      lng: true,
      role: true,
      kycStatus: true,
      createdAt: true,
      referralCode: true,
    },
  });

  await insertInChunks(
    createdUsers.map((u) => ({ userId: u.id, available: 0, pending: 0 })),
    SEED_COUNTS.BATCH_SIZE,
    (chunk) => prisma.wallet.createMany({ data: chunk }),
  );

  await insertInChunks(
    createdUsers.map((u, idx) => ({
      userId: u.id,
      receiverName: u.fullName,
      phone: u.phone || '0900000000',
      province: u.province || 'TP. Hồ Chí Minh',
      street: userStreets[idx] || '100 Lê Lợi',
      lat: u.lat ?? 10.7769,
      lng: u.lng ?? 106.7009,
      isDefault: true,
    })),
    SEED_COUNTS.BATCH_SIZE,
    (chunk) => prisma.address.createMany({ data: chunk }),
  );

  const addresses = await prisma.address.findMany({
    where: { isDefault: true },
    select: {
      id: true,
      userId: true,
      receiverName: true,
      phone: true,
      province: true,
      street: true,
      lat: true,
      lng: true,
    },
  });
  const addrByUser = new Map(addresses.map((a) => [a.userId, a]));

  // Chọn 60 seller tích cực (gồm seller1, seller2, và 58 user khác; 3 user cuối là "bad seller")
  const nonStaff = createdUsers.filter((u) => u.role === Role.USER);
  const sellerIds = new Set<number>();
  const badSellerIds = new Set<number>();
  const sellerCandidates = nonStaff.filter((u) => u.email !== 'buyer1@reloop.vn' && u.email !== 'buyer2@reloop.vn');

  for (const u of sellerCandidates.slice(0, SEED_COUNTS.ACTIVE_SELLERS)) {
    sellerIds.add(u.id);
  }
  const sellerIdList = Array.from(sellerIds);
  for (const id of sellerIdList.slice(-SEED_COUNTS.BAD_SELLERS)) {
    badSellerIds.add(id);
  }

  const users: SeededUser[] = createdUsers.map((u) => ({
    ...u,
    phone: u.phone || '0900000000',
    province: u.province || 'TP. Hồ Chí Minh',
    lat: u.lat ?? 10.7769,
    lng: u.lng ?? 106.7009,
    isSeller: sellerIds.has(u.id),
    isBadSeller: badSellerIds.has(u.id),
    address: addrByUser.get(u.id)!,
  }));

  const sellers = users.filter((u) => u.isSeller);
  const buyers = users.filter((u) => u.role === Role.USER);
  const admin = users.find((u) => u.role === Role.ADMIN)!;
  const mod = users.find((u) => u.role === Role.MODERATOR)!;

  console.log(
    `  [users] ${users.length} users (${sellers.length} sellers, ${badSellerIds.size} bad sellers)`,
  );
  return { users, sellers, buyers, admin, mod };
}

