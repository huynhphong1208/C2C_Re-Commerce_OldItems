import { CampaignType, PrismaClient, VoucherScope, VoucherType } from '@prisma/client';

export async function seedMarketing(prisma: PrismaClient) {
  const now = new Date();
  const startsAt = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const flashEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const monthEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const flashSale = await prisma.campaign.upsert({
    where: { slug: 'thu-6-xanh' },
    update: {
      isActive: true,
      startsAt,
      endsAt: flashEndsAt,
    },
    create: {
      name: 'Thứ 6 Xanh – Flash Sale Đồ Cũ',
      slug: 'thu-6-xanh',
      type: CampaignType.FLASH_SALE,
      utmSource: 'tiktok',
      utmMedium: 'video',
      utmCampaign: 'friday_green',
      heroTitle: 'Thứ 6 Xanh – Giảm đến 50.000đ & Freeship toàn quốc',
      content:
        'Săn đồ cũ chất lượng cao được bảo vệ bởi cơ chế ký quỹ ReLoop Escrow, đồng thời góp phần giảm rác thải thời trang.',
      startsAt,
      endsAt: flashEndsAt,
      isActive: true,
    },
  });

  const vouchers = [
    {
      code: 'XANH20',
      name: 'Giảm 20.000đ đơn từ 100.000đ',
      type: VoucherType.FIXED,
      scope: VoucherScope.PLATFORM,
      value: 20000,
      maxDiscount: null,
      minOrder: 100000,
      usageLimit: 500,
      perUserLimit: 2,
      startsAt,
      endsAt: flashEndsAt,
      isActive: true,
      campaignId: flashSale.id,
    },
    {
      code: 'RELOOP10',
      name: 'Giảm 10% tối đa 50.000đ đơn từ 200.000đ',
      type: VoucherType.PERCENT,
      scope: VoucherScope.PLATFORM,
      value: 10,
      maxDiscount: 50000,
      minOrder: 200000,
      usageLimit: 300,
      perUserLimit: 2,
      startsAt,
      endsAt: monthEndsAt,
      isActive: true,
      campaignId: flashSale.id,
    },
    {
      code: 'FREESHIP30',
      name: 'Hỗ trợ phí vận chuyển tối đa 30.000đ',
      type: VoucherType.FREESHIP,
      scope: VoucherScope.PLATFORM,
      value: 30000,
      maxDiscount: 30000,
      minOrder: 150000,
      usageLimit: 500,
      perUserLimit: 3,
      startsAt,
      endsAt: monthEndsAt,
      isActive: true,
      campaignId: flashSale.id,
    },
  ];

  for (const v of vouchers) {
    await prisma.voucher.upsert({
      where: { code: v.code },
      update: {
        name: v.name,
        isActive: true,
        startsAt: v.startsAt,
        endsAt: v.endsAt,
        campaignId: v.campaignId,
      },
      create: v,
    });
  }

  console.log(`Seeded 1 flash sale campaign (thu-6-xanh) and ${vouchers.length} vouchers`);
}

