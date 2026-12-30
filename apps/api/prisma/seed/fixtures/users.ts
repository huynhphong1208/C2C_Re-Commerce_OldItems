import { KycStatus, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const DEFAULT_USERS: Array<{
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
  },
];

export async function seedUsers(prisma: PrismaClient) {
  const passwordHash = await bcrypt.hash('Reloop@123', 12);

  for (const data of DEFAULT_USERS) {
    const user = await prisma.user.upsert({
      where: { email: data.email },
      update: {
        fullName: data.fullName,
        role: data.role,
        kycStatus: data.kycStatus,
        phoneVerified: data.phoneVerified,
      },
      create: {
        ...data,
        passwordHash,
      },
    });

    await prisma.wallet.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        available: 0,
        pending: 0,
      },
    });

    if (data.username === 'buyer1' || data.username === 'buyer2') {
      const addrCount = await prisma.address.count({ where: { userId: user.id } });
      if (addrCount === 0) {
        await prisma.address.create({
          data: {
            userId: user.id,
            receiverName: data.fullName,
            phone: data.phone,
            province: data.province,
            ward: data.username === 'buyer1' ? 'Phường Bến Nghé' : 'Phường Hải Châu',
            street:
              data.username === 'buyer1'
                ? '120 Nguyễn Huệ, Quận 1'
                : '55 Bạch Đằng, Hải Châu',
            lat: data.lat,
            lng: data.lng,
            isDefault: true,
          },
        });
      }
    }
  }

  console.log(`Seeded ${DEFAULT_USERS.length} default users (password: Reloop@123)`);
}

