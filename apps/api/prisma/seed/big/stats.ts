import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

function writeCsv(filePath: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const content = [headers.join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  fs.writeFileSync(filePath, '\uFEFF' + content, 'utf8');
}

export async function verifyAndExportStats(prisma: PrismaClient, seed: number) {
  // 1. Kiểm tra toàn vẹn tự động
  const [ledgerGroups, escrowAgg, heldEscrows, soldWithoutOrder, purchaseEvents, totalOrders] =
    await Promise.all([
      prisma.ledgerEntry.groupBy({
        by: ['txnGroup'],
        _sum: { debit: true, credit: true },
      }),
      prisma.ledgerEntry.aggregate({
        where: { account: 'ESCROW_HOLDING' },
        _sum: { debit: true, credit: true },
      }),
      prisma.escrow.findMany({
        where: { status: 'HELD' },
        select: { amountHeld: true, refundedAmount: true },
      }),
      prisma.listing.count({
        where: {
          status: 'SOLD',
          orderItems: { none: {} },
        },
      }),
      prisma.event.count({ where: { name: 'purchase' } }),
      prisma.order.count(),
    ]);

  const unbalanced = ledgerGroups.filter(
    (g) => (g._sum.debit ?? 0) !== (g._sum.credit ?? 0),
  );
  const ledgerEscrowBalance =
    (escrowAgg._sum.credit ?? 0) - (escrowAgg._sum.debit ?? 0);
  const heldEscrowSum = heldEscrows.reduce(
    (s, e) => s + (e.amountHeld - e.refundedAmount),
    0,
  );

  if (unbalanced.length > 0) {
    throw new Error(`Ledger unbalanced in ${unbalanced.length} groups!`);
  }
  if (ledgerEscrowBalance !== heldEscrowSum) {
    throw new Error(
      `Escrow mismatch: ledger=${ledgerEscrowBalance}, held=${heldEscrowSum}`,
    );
  }
  if (soldWithoutOrder > 0) {
    throw new Error(`Found ${soldWithoutOrder} SOLD listings without OrderItem!`);
  }
  if (purchaseEvents > totalOrders) {
    throw new Error(
      `Purchase events (${purchaseEvents}) exceed total orders (${totalOrders})!`,
    );
  }

  // 2. Thống kê mô tả
  const [
    users,
    categories,
    brands,
    listings,
    recyclePoints,
    payments,
    orders,
    escrows,
    ledgerEntries,
    disputes,
    reviews,
    campaigns,
    vouchers,
    events,
    loginLogs,
    referralClicks,
    referrals,
    blogPosts,
    withdrawals,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.category.count(),
    prisma.brand.count(),
    prisma.listing.count(),
    prisma.recyclePoint.count(),
    prisma.payment.count(),
    prisma.order.count(),
    prisma.escrow.count(),
    prisma.ledgerEntry.count(),
    prisma.dispute.count(),
    prisma.review.count(),
    prisma.campaign.count(),
    prisma.voucher.count(),
    prisma.event.count(),
    prisma.loginLog.count(),
    prisma.referralClick.count(),
    prisma.referral.count(),
    prisma.blogPost.count(),
    prisma.withdrawal.count(),
  ]);

  const byStatus = await prisma.order.groupBy({
    by: ['status'],
    _count: { _all: true },
    _sum: { subtotal: true, total: true },
  });
  const byProvince = await prisma.order.groupBy({
    by: ['province'],
    _count: { _all: true },
    _sum: { subtotal: true },
  });
  byProvince.sort((a, b) => b._count._all - a._count._all);

  const byUtm = await prisma.event.groupBy({
    by: ['utmSource'],
    where: { name: 'page_view' },
    _count: { _all: true },
  });
  const purchaseByUtm = await prisma.order.groupBy({
    by: ['utmSource'],
    where: { status: { not: 'CANCELLED' } },
    _count: { _all: true },
    _sum: { subtotal: true },
  });
  const purchaseMap = new Map(purchaseByUtm.map((p) => [p.utmSource ?? 'direct', p]));

  const outDir = path.resolve(__dirname, '../../../../../docs/data');
  fs.mkdirSync(outDir, { recursive: true });

  const summaryRows: Array<[string, number]> = [
    ['User', users],
    ['Category', categories],
    ['Brand', brands],
    ['Listing', listings],
    ['RecyclePoint', recyclePoints],
    ['Campaign', campaigns],
    ['Voucher', vouchers],
    ['Payment', payments],
    ['Order', orders],
    ['Escrow', escrows],
    ['LedgerEntry', ledgerEntries],
    ['Dispute', disputes],
    ['Review', reviews],
    ['Withdrawal', withdrawals],
    ['Event', events],
    ['LoginLog', loginLogs],
    ['ReferralClick', referralClicks],
    ['Referral', referrals],
    ['BlogPost', blogPosts],
  ];

  writeCsv(path.join(outDir, 'summary_tables.csv'), ['Bang', 'So_ban_ghi'], summaryRows);
  writeCsv(
    path.join(outDir, 'orders_by_status.csv'),
    ['Trang_thai', 'So_don', 'GMV_VND', 'Tong_thanh_toan_VND'],
    byStatus.map((s) => [s.status, s._count._all, s._sum.subtotal ?? 0, s._sum.total ?? 0]),
  );
  writeCsv(
    path.join(outDir, 'orders_by_province.csv'),
    ['Tinh_thanh_moi', 'So_don', 'GMV_VND'],
    byProvince.map((p) => [p.province, p._count._all, p._sum.subtotal ?? 0]),
  );
  writeCsv(
    path.join(outDir, 'events_by_utm.csv'),
    ['Nguon_UTM', 'Page_Views', 'So_don_da_thanh_toan', 'GMV_VND'],
    byUtm.map((u) => {
      const key = u.utmSource ?? 'direct';
      const po = purchaseMap.get(key);
      return [key, u._count._all, po?._count._all ?? 0, po?._sum.subtotal ?? 0];
    }),
  );

  const md = [
    `# Thống kê mô tả dữ liệu mô phỏng ReLoop (Seed=${seed})`,
    '',
    `- **Khoảng thời gian:** 01/07/2026 → 30/12/2026 (6 tháng)`,
    `- **Đơn vị hành chính:** 34 tỉnh/thành mới (Nghị quyết 202/2025/QH15)`,
    `- **Kiểm tra toàn vẹn:**`,
    `  - Nhóm bút toán sổ cái cân bằng: **${ledgerGroups.length}/${ledgerGroups.length}** (0 nhóm lệch)`,
    `  - Số dư \`ESCROW_HOLDING\`: **${ledgerEscrowBalance.toLocaleString('vi-VN')}đ** (khớp 100% Σ Escrow HELD)`,
    `  - Listing \`SOLD\` thiếu đơn hàng: **${soldWithoutOrder}**`,
    `  - Event \`purchase\`: **${purchaseEvents}** / **${totalOrders}** đơn hàng`,
    '',
    '## 1. Tổng số bản ghi theo bảng',
    '',
    '| Bảng | Số bản ghi |',
    '|---|---:|',
    ...summaryRows.map(([t, c]) => `| \`${t}\` | ${c.toLocaleString('vi-VN')} |`),
    '',
    '## 2. Phân bố đơn hàng theo trạng thái',
    '',
    '| Trạng thái | Số đơn | GMV (VND) | Tổng thanh toán (VND) |',
    '|---|---:|---:|---:|',
    ...byStatus.map(
      (s) =>
        `| \`${s.status}\` | ${s._count._all} | ${(s._sum.subtotal ?? 0).toLocaleString('vi-VN')} | ${(s._sum.total ?? 0).toLocaleString('vi-VN')} |`,
    ),
    '',
    '## 3. Top 10 tỉnh/thành mới theo số đơn',
    '',
    '| Tỉnh / Thành phố | Số đơn | GMV (VND) |',
    '|---|---:|---:|',
    ...byProvince
      .slice(0, 10)
      .map(
        (p) =>
          `| ${p.province} | ${p._count._all} | ${(p._sum.subtotal ?? 0).toLocaleString('vi-VN')} |`,
      ),
    '',
    '## 4. Hiệu quả theo nguồn UTM',
    '',
    '| Nguồn UTM | Page Views | Đơn đã thanh toán | GMV (VND) |',
    '|---|---:|---:|---:|',
    ...byUtm.map((u) => {
      const key = u.utmSource ?? 'direct';
      const po = purchaseMap.get(key);
      return `| \`${key}\` | ${u._count._all.toLocaleString('vi-VN')} | ${po?._count._all ?? 0} | ${(po?._sum.subtotal ?? 0).toLocaleString('vi-VN')} |`;
    }),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(outDir, 'thong-ke-mo-ta.md'), md, 'utf8');
  console.log(`  [stats] Integrity OK & exported docs/data/thong-ke-mo-ta.md (+4 CSV)`);
}

