import {
  DisputeReason,
  DisputeStatus,
  EscrowStatus,
  LedgerAccount,
  ListingStatus,
  OfferStatus,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  PrismaClient,
  VoucherType,
  WithdrawalStatus,
} from '@prisma/client';
import { BR } from '@reloop/shared';
import * as crypto from 'crypto';
import {
  SEED_COUNTS,
  SEED_RANGE,
  SeedRng,
  UTM_SOURCES,
  calcProtectionFee,
  calcShippingFee,
  insertInChunks,
  pickSeasonalOrderDate,
  randomDateBetween,
} from './config';
import { SeededListing } from './listings';
import { SeededVoucher } from './marketing';
import { SeededUser } from './users';

export interface SeededPurchaseOrder {
  orderId: number;
  buyerId: number;
  listingId: number;
  total: number;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  deviceType: string;
  createdAt: Date;
}

const DISPUTE_REASONS: DisputeReason[] = [
  DisputeReason.NOT_AS_DESCRIBED,
  DisputeReason.DAMAGED,
  DisputeReason.NOT_RECEIVED,
  DisputeReason.MISSING_PARTS,
  DisputeReason.COUNTERFEIT,
];

const FAIL_REASONS = [
  'VNPAY_24',
  'VNPAY_51',
  'EXPIRED_RESERVATION',
  'PAYOS_CANCELLED',
  'VNPAY_97_INVALID_SIGNATURE',
] as const;

const GOOD_REVIEW_COMMENTS = [
  'Hàng đúng mô tả, giao nhanh, đóng gói cẩn thận.',
  'Chất vải còn rất đẹp, cảm ơn shop đã tư vấn nhiệt tình!',
  'Màu ngoài nhìn y như ảnh, rất yên tâm khi mua qua Escrow.',
  'Đồ sạch sẽ thơm tho, sẽ ủng hộ shop lần sau.',
  'Phom dáng chuẩn số đo shop ghi, rất hài lòng.',
  'Giao dịch mượt mà, đáng tiền hơn mua mới rất nhiều.',
];

const BAD_REVIEW_COMMENTS = [
  'Hàng không đúng tình trạng mô tả, có vết ố chưa chụp ảnh.',
  'Người bán gửi hàng khá chậm, phải đợi gần hết hạn.',
  'Chất lượng chỉ ở mức tạm ổn so với giá.',
];

function computeVoucherDiscount(
  voucher: SeededVoucher,
  subtotal: number,
  shippingFee: number,
): number {
  if (subtotal < voucher.minOrder) return 0;
  if (voucher.type === VoucherType.PERCENT) {
    const raw = Math.floor((subtotal * voucher.value) / 100);
    return Math.min(subtotal, voucher.maxDiscount != null ? Math.min(raw, voucher.maxDiscount) : raw);
  }
  if (voucher.type === VoucherType.FIXED) {
    return Math.min(subtotal, voucher.value);
  }
  return Math.min(shippingFee, voucher.maxDiscount ?? voucher.value);
}

function addHours(d: Date, h: number): Date {
  return new Date(d.getTime() + h * 60 * 60 * 1000);
}

function clampToEnd(d: Date): Date {
  return d > SEED_RANGE.END ? new Date(SEED_RANGE.END.getTime()) : d;
}

export async function seedBigOrders(
  prisma: PrismaClient,
  rng: SeedRng,
  users: SeededUser[],
  buyers: SeededUser[],
  admin: SeededUser,
  poolForOrders: SeededListing[],
  vouchers: SeededVoucher[],
) {
  const userById = new Map(users.map((u) => [u.id, u]));
  const shuffledListings = rng.shuffle(poolForOrders).slice(0, SEED_COUNTS.TARGET_ORDERS);
  const walletAvailable = new Map<number, number>();
  const walletPending = new Map<number, number>();
  const greenPointsByUser = new Map<number, number>();
  const voucherUsedCount = new Map<number, number>();
  const sellerDisputeLost = new Map<number, number>();
  const sellerRatings = new Map<number, number[]>();

  const incMap = (m: Map<number, number>, k: number, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  // Gom 1–3 đơn/payment
  const orderDateSlots: Date[] = [];
  for (let i = 0; i < shuffledListings.length; i++) {
    orderDateSlots.push(pickSeasonalOrderDate(rng));
  }
  orderDateSlots.sort((a, b) => a.getTime() - b.getTime());

  let cursor = 0;
  let paySeq = 1;
  let orderSeq = 1;
  let releasedCount = 0;
  let disputeCount = 0;
  const purchaseOrders: SeededPurchaseOrder[] = [];
  const notifRows: any[] = [];
  const greenPointRows: any[] = [];
  const auditRows: any[] = [];

  const listingSoldUpdates: Array<{ id: number; status: ListingStatus; soldAt: Date | null }> = [];
  const reviewRows: any[] = [];
  const withdrawalRows: any[] = [];

  while (cursor < shuffledListings.length) {
    const groupSize = rng.bool(0.76) ? 1 : rng.bool(0.75) ? 2 : 3;
    const chunk = shuffledListings.slice(cursor, cursor + groupSize);
    const createdAt = orderDateSlots[cursor];
    cursor += chunk.length;

    const buyer = rng.pick(buyers.filter((b) => chunk.every((l) => l.sellerId !== b.id)));
    const utm = rng.pickWeighted(UTM_SOURCES, (u) => u.weight);
    const deviceType = rng.pickWeighted(
      ['mobile', 'desktop', 'tablet'] as const,
      (d) => (d === 'mobile' ? 0.68 : d === 'desktop' ? 0.27 : 0.05),
    );
    const provider = rng.pickWeighted(
      [PaymentProvider.VNPAY, PaymentProvider.PAYOS, PaymentProvider.WALLET] as const,
      (p) => (p === 'VNPAY' ? 0.52 : p === 'PAYOS' ? 0.34 : 0.14),
    );

    const daysBeforeEnd = (SEED_RANGE.END.getTime() - createdAt.getTime()) / (24 * 60 * 60 * 1000);
    const isPaymentFailed = rng.bool(0.08);
    const isRecent = daysBeforeEnd < 12;

    // Tính tiền từng đơn con
    const subOrders = chunk.map((listing) => {
      const seller = userById.get(listing.sellerId)!;
      const useOffer = rng.bool(0.2);
      const effectivePrice = useOffer
        ? Math.max(10000, Math.round((listing.price * rng.float(0.78, 0.94)) / 1000) * 1000)
        : listing.price;
      const ship = calcShippingFee(
        { lat: listing.lat, lng: listing.lng },
        { lat: buyer.address.lat, lng: buyer.address.lng },
        listing.weightG,
      );
      const protectionFee = calcProtectionFee(effectivePrice);
      const ageDays = Math.max(0, (createdAt.getTime() - seller.createdAt.getTime()) / (24 * 60 * 60 * 1000));
      const commissionRate =
        ageDays < BR.NEW_SELLER_DAYS ? BR.NEW_SELLER_COMMISSION_RATE : BR.COMMISSION_RATE;
      const commission = Math.round(effectivePrice * commissionRate);
      return {
        listing,
        seller,
        useOffer,
        subtotal: effectivePrice,
        shippingFee: ship.fee,
        distanceKm: ship.distanceKm,
        protectionFee,
        commissionRate,
        commission,
        discount: 0,
        total: effectivePrice + ship.fee + protectionFee,
      };
    });

    const totalSubtotal = subOrders.reduce((s, o) => s + o.subtotal, 0);
    const totalShipping = subOrders.reduce((s, o) => s + o.shippingFee, 0);

    // Áp voucher nếu phù hợp khung thời gian
    const eligibleVouchers = vouchers.filter(
      (v) => v.startsAt <= createdAt && v.endsAt >= createdAt && totalSubtotal >= v.minOrder,
    );
    const chosenVoucher =
      eligibleVouchers.length > 0 && rng.bool(0.32) ? rng.pick(eligibleVouchers) : null;
    const totalVoucherDiscount = chosenVoucher
      ? computeVoucherDiscount(chosenVoucher, totalSubtotal, totalShipping)
      : 0;

    if (chosenVoucher && totalVoucherDiscount > 0) {
      let rem = totalVoucherDiscount;
      for (let i = 0; i < subOrders.length; i++) {
        const o = subOrders[i];
        const share =
          i === subOrders.length - 1
            ? rem
            : Math.min(rem, Math.round((totalVoucherDiscount * o.subtotal) / totalSubtotal));
        o.discount = Math.min(share, o.subtotal + o.shippingFee);
        o.total = Math.max(0, o.subtotal + o.shippingFee + o.protectionFee - o.discount);
        rem -= o.discount;
      }
    }

    const paymentAmount = subOrders.reduce((s, o) => s + o.total, 0);
    const payCode = `PAY${String(paySeq++).padStart(6, '0')}`;
    const failReason = isPaymentFailed
      ? rng.bool(0.06)
        ? FAIL_REASONS[4] // ~0.5% tổng số payment là sai chữ ký
        : rng.pick(FAIL_REASONS.slice(0, 4))
      : null;

    const payment = await prisma.payment.create({
      data: {
        code: payCode,
        buyerId: buyer.id,
        provider,
        amount: paymentAmount,
        providerTxnId: isPaymentFailed ? null : `${provider}-${payCode}`,
        status: isPaymentFailed ? PaymentStatus.FAILED : PaymentStatus.SUCCESS,
        signatureValid: isPaymentFailed && failReason === FAIL_REASONS[4] ? false : true,
        failureReason: failReason,
        paidAt: isPaymentFailed ? null : addHours(createdAt, 0.08),
        createdAt,
      },
    });

    if (chosenVoucher && totalVoucherDiscount > 0 && !isPaymentFailed) {
      await prisma.voucherUsage.create({
        data: {
          voucherId: chosenVoucher.id,
          userId: buyer.id,
          paymentId: payment.id,
          discount: totalVoucherDiscount,
          createdAt,
        },
      });
      incMap(voucherUsedCount, chosenVoucher.id, 1);
    }

    for (const sub of subOrders) {
      const code = `RL${String(orderSeq++).padStart(6, '0')}`;
      const isBadSeller = sub.seller.isBadSeller;

      let status: OrderStatus;
      if (isPaymentFailed) {
        status = OrderStatus.CANCELLED;
      } else if (isRecent) {
        status = rng.pickWeighted(
          [OrderStatus.PAID_HELD, OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.RELEASED, OrderStatus.DISPUTED] as const,
          (s) =>
            s === 'PAID_HELD'
              ? 0.25
              : s === 'SHIPPED'
                ? 0.3
                : s === 'DELIVERED'
                  ? 0.22
                  : s === 'DISPUTED'
                    ? 0.05
                    : 0.18,
        );
      } else {
        const disputeChance = isBadSeller ? 0.32 : 0.032;
        if (rng.bool(disputeChance)) {
          status = rng.bool(0.65)
            ? OrderStatus.REFUNDED
            : rng.bool(0.6)
              ? OrderStatus.PARTIAL_REFUND
              : OrderStatus.RELEASED;
        } else if (rng.bool(0.032)) {
          status = OrderStatus.CANCELLED_REFUNDED;
        } else {
          status = OrderStatus.RELEASED;
        }
      }

      const paidAt = isPaymentFailed ? null : addHours(createdAt, 0.08);
      const shipDeadline = paidAt ? addHours(paidAt, BR.SHIP_DEADLINE_HOURS) : null;
      const shippedAt =
        paidAt && !['CANCELLED_REFUNDED', 'PAID_HELD'].includes(status)
          ? clampToEnd(addHours(paidAt, rng.float(2, isBadSeller ? 46 : 36)))
          : null;
      const deliveredAt =
        shippedAt && !['SHIPPED'].includes(status)
          ? clampToEnd(addHours(shippedAt, rng.float(24, 96)))
          : null;
      const inspectionDeadline = deliveredAt ? addHours(deliveredAt, BR.INSPECTION_HOURS) : null;
      const completedAt =
        deliveredAt && ['RELEASED', 'COMPLETED'].includes(status)
          ? clampToEnd(addHours(deliveredAt, rng.float(2, 70)))
          : null;
      const releasedAt =
        completedAt && status === OrderStatus.RELEASED
          ? clampToEnd(addHours(completedAt, 0.2))
          : null;
      const cancelledAt =
        ['CANCELLED', 'CANCELLED_REFUNDED'].includes(status) && paidAt !== null
          ? clampToEnd(addHours(paidAt, rng.float(1, 48)))
          : status === OrderStatus.CANCELLED
            ? clampToEnd(addHours(createdAt, 0.25))
            : null;

      let offerId: number | null = null;
      if (sub.useOffer && !isPaymentFailed) {
        const offer = await prisma.offer.create({
          data: {
            listingId: sub.listing.id,
            buyerId: buyer.id,
            amount: sub.subtotal,
            status: OfferStatus.USED,
            expiresAt: addHours(createdAt, 24),
            createdAt: addHours(createdAt, -rng.float(1, 18)),
          },
        });
        offerId = offer.id;
      }

      const order = await prisma.order.create({
        data: {
          code,
          paymentId: payment.id,
          buyerId: buyer.id,
          sellerId: sub.seller.id,
          addressSnapshot: {
            receiverName: buyer.address.receiverName,
            phone: buyer.address.phone,
            province: buyer.address.province,
            street: buyer.address.street,
            lat: buyer.address.lat,
            lng: buyer.address.lng,
          },
          province: buyer.address.province,
          subtotal: sub.subtotal,
          shippingFee: sub.shippingFee,
          protectionFee: sub.protectionFee,
          discount: sub.discount,
          commissionRate: sub.commissionRate,
          commission: sub.commission,
          total: sub.total,
          status,
          voucherCode: chosenVoucher && sub.discount > 0 ? chosenVoucher.code : null,
          utmSource: utm.source,
          utmMedium: utm.medium,
          utmCampaign: utm.source === 'direct' ? null : `${utm.source}_2026`,
          deviceType,
          shipDeadline,
          deliveredAt,
          inspectionDeadline,
          completedAt,
          releasedAt,
          cancelledAt,
          cancelReason:
            status === OrderStatus.CANCELLED
              ? failReason
              : status === OrderStatus.CANCELLED_REFUNDED
                ? 'Người bán quá hạn gửi hàng 48 giờ'
                : null,
          createdAt,
        },
      });

      await prisma.orderItem.create({
        data: {
          orderId: order.id,
          listingId: sub.listing.id,
          titleSnapshot: sub.listing.title,
          priceSnapshot: sub.subtotal,
          offerId,
        },
      });

      // OrderStatusHistory (cho biểu đồ Sankey)
      const hist: any[] = [
        { orderId: order.id, fromStatus: null, toStatus: OrderStatus.PENDING_PAYMENT, actorId: buyer.id, note: 'Đặt hàng', createdAt },
      ];
      if (status === OrderStatus.CANCELLED) {
        hist.push({ orderId: order.id, fromStatus: OrderStatus.PENDING_PAYMENT, toStatus: OrderStatus.CANCELLED, actorId: null, note: failReason, createdAt: cancelledAt ?? createdAt });
      } else {
        hist.push({ orderId: order.id, fromStatus: OrderStatus.PENDING_PAYMENT, toStatus: OrderStatus.PAID_HELD, actorId: null, note: 'Thanh toán vào Escrow', createdAt: paidAt! });
        if (status === OrderStatus.CANCELLED_REFUNDED) {
          hist.push({ orderId: order.id, fromStatus: OrderStatus.PAID_HELD, toStatus: OrderStatus.CANCELLED_REFUNDED, actorId: null, note: 'Quá hạn gửi 48h', createdAt: cancelledAt! });
        } else if (shippedAt) {
          hist.push({ orderId: order.id, fromStatus: OrderStatus.PAID_HELD, toStatus: OrderStatus.SHIPPED, actorId: sub.seller.id, note: 'Đã gửi hàng', createdAt: shippedAt });
          if (deliveredAt) {
            hist.push({ orderId: order.id, fromStatus: OrderStatus.SHIPPED, toStatus: OrderStatus.DELIVERED, actorId: null, note: 'Đã giao hàng', createdAt: deliveredAt });
            if (['DISPUTED', 'REFUNDED', 'PARTIAL_REFUND'].includes(status)) {
              const dispAt = clampToEnd(addHours(deliveredAt, rng.float(2, 48)));
              hist.push({ orderId: order.id, fromStatus: OrderStatus.DELIVERED, toStatus: OrderStatus.DISPUTED, actorId: buyer.id, note: 'Mở khiếu nại', createdAt: dispAt });
              if (status !== OrderStatus.DISPUTED) {
                hist.push({ orderId: order.id, fromStatus: OrderStatus.DISPUTED, toStatus: status, actorId: admin.id, note: 'Admin phân xử', createdAt: clampToEnd(addHours(dispAt, rng.float(12, 96))) });
              }
            } else if (completedAt) {
              hist.push({ orderId: order.id, fromStatus: OrderStatus.DELIVERED, toStatus: OrderStatus.COMPLETED, actorId: buyer.id, note: 'Hoàn tất kiểm hàng', createdAt: completedAt });
              if (releasedAt) {
                hist.push({ orderId: order.id, fromStatus: OrderStatus.COMPLETED, toStatus: OrderStatus.RELEASED, actorId: null, note: 'Giải ngân ví người bán', createdAt: releasedAt });
              }
            }
          }
        }
      }
      await prisma.orderStatusHistory.createMany({ data: hist });

      if (shippedAt) {
        await prisma.shipment.create({
          data: {
            orderId: order.id,
            carrier: rng.pick(['GHN_MOCK', 'GHTK_MOCK', 'MEETUP']),
            trackingCode: `GHN${String(order.id).padStart(8, '0')}`,
            handoverToken: `HO_${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
            distanceKm: sub.distanceKm,
            weightG: sub.listing.weightG,
            shippedAt,
            deliveredAt,
          },
        });
      }

      // Listing status sync
      listingSoldUpdates.push({
        id: sub.listing.id,
        status: isPaymentFailed ? ListingStatus.ACTIVE : ListingStatus.SOLD,
        soldAt: isPaymentFailed ? null : paidAt,
      });

      // Escrow & double-entry Ledger (Σdebit === Σcredit tuyệt đối)
      if (!isPaymentFailed) {
        const srcAcc =
          provider === PaymentProvider.WALLET
            ? LedgerAccount.BUYER_WALLET
            : LedgerAccount.BUYER_EXTERNAL;
        let escStatus: EscrowStatus = EscrowStatus.HELD;
        let refundedAmount = 0;
        let escReleasedAt: Date | null = null;

        if (status === OrderStatus.RELEASED) {
          escStatus = EscrowStatus.RELEASED;
          escReleasedAt = releasedAt;
        } else if (status === OrderStatus.REFUNDED || status === OrderStatus.CANCELLED_REFUNDED) {
          escStatus = EscrowStatus.REFUNDED;
          refundedAmount = sub.total;
          escReleasedAt = cancelledAt ?? clampToEnd(addHours(deliveredAt ?? paidAt!, 48));
        } else if (status === OrderStatus.PARTIAL_REFUND) {
          escStatus = EscrowStatus.PARTIAL_REFUNDED;
          refundedAmount = Math.round(sub.total * rng.float(0.3, 0.55));
          escReleasedAt = clampToEnd(addHours(deliveredAt ?? paidAt!, 72));
        }

        const escrow = await prisma.escrow.create({
          data: {
            orderId: order.id,
            amountHeld: sub.total,
            refundedAmount,
            status: escStatus,
            heldAt: paidAt!,
            releasedAt: escReleasedAt,
          },
        });

        const ledgerRows: any[] = [
          { txnGroup: `HOLD_${code}`, escrowId: escrow.id, userId: buyer.id, account: srcAcc, debit: sub.total, credit: 0, memo: `Thanh toán ${code}`, createdAt: paidAt! },
          { txnGroup: `HOLD_${code}`, escrowId: escrow.id, userId: buyer.id, account: LedgerAccount.ESCROW_HOLDING, debit: 0, credit: sub.total, memo: `Giữ ký quỹ ${code}`, createdAt: paidAt! },
        ];

        if (status === OrderStatus.RELEASED) {
          // Giải ngân cân bằng kể cả khi có voucher sàn tài trợ (discount)
          const sellerNet = sub.subtotal + sub.shippingFee - sub.commission;
          const platformFee = sub.commission + sub.protectionFee;
          const debitEntries: Array<{
            txnGroup: string;
            escrowId: number;
            userId: number | null;
            account: LedgerAccount;
            debit: number;
            credit: number;
            memo: string;
            createdAt: Date;
          }> = [
            { txnGroup: `REL_${code}`, escrowId: escrow.id, userId: sub.seller.id, account: LedgerAccount.ESCROW_HOLDING, debit: sub.total, credit: 0, memo: `Giải ngân ${code}`, createdAt: releasedAt! },
          ];
          if (sub.discount > 0) {
            debitEntries.push({
              txnGroup: `REL_${code}`,
              escrowId: escrow.id,
              userId: null,
              account: LedgerAccount.PLATFORM_REVENUE,
              debit: sub.discount,
              credit: 0,
              memo: `Tài trợ voucher ${code}`,
              createdAt: releasedAt!,
            });
          }
          ledgerRows.push(
            ...debitEntries,
            { txnGroup: `REL_${code}`, escrowId: escrow.id, userId: sub.seller.id, account: LedgerAccount.SELLER_WALLET, debit: 0, credit: sellerNet, memo: `Nhận tiền bán ${code}`, createdAt: releasedAt! },
            { txnGroup: `REL_${code}`, escrowId: escrow.id, userId: null, account: LedgerAccount.PLATFORM_REVENUE, debit: 0, credit: platformFee, memo: `Phí sàn & bảo vệ ${code}`, createdAt: releasedAt! },
          );
          if ((SEED_RANGE.END.getTime() - releasedAt!.getTime()) < 24 * 60 * 60 * 1000) {
            incMap(walletPending, sub.seller.id, sellerNet);
          } else {
            incMap(walletAvailable, sub.seller.id, sellerNet);
          }
          releasedCount++;

          // Điểm Xanh
          const buyerPts = Math.max(1, Math.floor(sub.subtotal / 10000) * BR.GREEN_POINTS.PER_10K_PURCHASE);
          incMap(greenPointsByUser, buyer.id, buyerPts);
          incMap(greenPointsByUser, sub.seller.id, BR.GREEN_POINTS.SALE);
          greenPointRows.push(
            { userId: buyer.id, type: 'PURCHASE', points: buyerPts, refType: 'Order', refId: String(order.id), createdAt: releasedAt! },
            { userId: sub.seller.id, type: 'SALE', points: BR.GREEN_POINTS.SALE, refType: 'Order', refId: String(order.id), createdAt: releasedAt! },
          );

          // Review (80% đơn RELEASED)
          if (rng.bool(0.8)) {
            const rating = isBadSeller ? rng.int(1, 3) : rng.pickWeighted([5, 4, 3] as const, (r) => (r === 5 ? 0.72 : r === 4 ? 0.22 : 0.06));
            const hasPhoto = rng.bool(0.35);
            reviewRows.push({
              orderId: order.id,
              authorId: buyer.id,
              targetId: sub.seller.id,
              direction: 'BUYER_TO_SELLER',
              rating,
              comment: rating >= 4 ? rng.pick(GOOD_REVIEW_COMMENTS) : rng.pick(BAD_REVIEW_COMMENTS),
              images: hasPhoto ? ['https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546274/reloop/catalog/ao-thun/01.jpg'] : undefined,
              createdAt: clampToEnd(addHours(releasedAt!, rng.float(2, 72))),
            });
            const list = sellerRatings.get(sub.seller.id) ?? [];
            list.push(rating);
            sellerRatings.set(sub.seller.id, list);
            if (hasPhoto) {
              incMap(greenPointsByUser, buyer.id, BR.GREEN_POINTS.REVIEW_PHOTO);
              greenPointRows.push({ userId: buyer.id, type: 'REVIEW_PHOTO', points: BR.GREEN_POINTS.REVIEW_PHOTO, refType: 'Order', refId: String(order.id), createdAt: releasedAt! });
            }
          }
        } else if (status === OrderStatus.REFUNDED || status === OrderStatus.CANCELLED_REFUNDED) {
          ledgerRows.push(
            { txnGroup: `REF_${code}`, escrowId: escrow.id, userId: buyer.id, account: LedgerAccount.ESCROW_HOLDING, debit: sub.total, credit: 0, memo: `Hoàn ký quỹ ${code}`, createdAt: escReleasedAt! },
            { txnGroup: `REF_${code}`, escrowId: escrow.id, userId: buyer.id, account: LedgerAccount.BUYER_WALLET, debit: 0, credit: sub.total, memo: `Hoàn tiền về ví ${code}`, createdAt: escReleasedAt! },
          );
          incMap(walletAvailable, buyer.id, sub.total);
        } else if (status === OrderStatus.PARTIAL_REFUND) {
          const remain = sub.total - refundedAmount;
          const platKeep = Math.min(remain, sub.protectionFee);
          const sellerKeep = remain - platKeep;
          ledgerRows.push(
            { txnGroup: `PART_${code}`, escrowId: escrow.id, userId: buyer.id, account: LedgerAccount.ESCROW_HOLDING, debit: sub.total, credit: 0, memo: `Phân xử hoàn một phần ${code}`, createdAt: escReleasedAt! },
            { txnGroup: `PART_${code}`, escrowId: escrow.id, userId: buyer.id, account: LedgerAccount.BUYER_WALLET, debit: 0, credit: refundedAmount, memo: `Hoàn một phần ${code}`, createdAt: escReleasedAt! },
            { txnGroup: `PART_${code}`, escrowId: escrow.id, userId: sub.seller.id, account: LedgerAccount.SELLER_WALLET, debit: 0, credit: sellerKeep, memo: `Phần giữ lại ${code}`, createdAt: escReleasedAt! },
            ...(platKeep > 0
              ? [{ txnGroup: `PART_${code}`, escrowId: escrow.id, userId: null, account: LedgerAccount.PLATFORM_REVENUE, debit: 0, credit: platKeep, memo: `Phí bảo vệ ${code}`, createdAt: escReleasedAt! }]
              : []),
          );
          incMap(walletAvailable, buyer.id, refundedAmount);
          incMap(walletAvailable, sub.seller.id, sellerKeep);
        }

        await prisma.ledgerEntry.createMany({ data: ledgerRows });

        // Dispute records
        if (['DISPUTED', 'REFUNDED', 'PARTIAL_REFUND'].includes(status)) {
          disputeCount++;
          const dOpened = clampToEnd(addHours(deliveredAt ?? paidAt!, rng.float(2, 48)));
          const dStatus =
            status === OrderStatus.REFUNDED
              ? DisputeStatus.RESOLVED_REFUND
              : status === OrderStatus.PARTIAL_REFUND
                ? DisputeStatus.RESOLVED_PARTIAL
                : DisputeStatus.OPEN;
          const reason = isBadSeller ? DisputeReason.NOT_AS_DESCRIBED : rng.pick(DISPUTE_REASONS);
          const dispute = await prisma.dispute.create({
            data: {
              orderId: order.id,
              openedById: buyer.id,
              reason,
              description: 'Sản phẩm nhận được có khác biệt so với mô tả tình trạng trong tin đăng.',
              status: dStatus,
              sellerResponse: dStatus === DisputeStatus.OPEN ? null : 'Đã tiếp nhận phản hồi từ người mua.',
              resolution: dStatus === DisputeStatus.OPEN ? null : 'Admin đã kiểm tra bằng chứng và đưa ra quyết định.',
              refundAmount: dStatus === DisputeStatus.OPEN ? null : refundedAmount,
              resolvedById: dStatus === DisputeStatus.OPEN ? null : admin.id,
              sellerDeadline: addHours(dOpened, 48),
              slaDeadline: addHours(dOpened, 120),
              createdAt: dOpened,
              resolvedAt: dStatus === DisputeStatus.OPEN ? null : escReleasedAt,
            },
          });
          await prisma.disputeEvidence.create({
            data: {
              disputeId: dispute.id,
              uploaderId: buyer.id,
              url: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546306/reloop/catalog/quan-jeans/02.jpg',
              type: 'IMAGE',
              createdAt: dOpened,
            },
          });
          if (status === OrderStatus.REFUNDED || status === OrderStatus.PARTIAL_REFUND) {
            incMap(sellerDisputeLost, sub.seller.id, 1);
            auditRows.push({
              actorId: admin.id,
              action: 'RESOLVE_DISPUTE',
              entity: 'Dispute',
              entityId: String(dispute.id),
              after: { result: dStatus, refundAmount: refundedAmount },
              ip: '118.69.10.22',
              createdAt: escReleasedAt ?? dOpened,
            });
          }
        }

        purchaseOrders.push({
          orderId: order.id,
          buyerId: buyer.id,
          listingId: sub.listing.id,
          total: sub.total,
          utmSource: utm.source,
          utmMedium: utm.medium,
          utmCampaign: utm.source === 'direct' ? '' : `${utm.source}_2026`,
          deviceType,
          createdAt,
        });

        notifRows.push({
          userId: sub.seller.id,
          type: 'ORDER_PAID',
          title: `Bạn có đơn hàng mới ${code}`,
          body: `Người mua đã thanh toán vào Escrow. Vui lòng gửi hàng trong 48 giờ.`,
          link: `/kenh-nguoi-ban/don-ban/${code}`,
          readAt: rng.bool(0.75) ? addHours(paidAt!, 2) : null,
          createdAt: paidAt!,
        });
      }
    }
  }

  // Batch insert reviews, green points, notifications
  await insertInChunks(reviewRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.review.createMany({ data: chunk }),
  );
  await insertInChunks(greenPointRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.greenPointTxn.createMany({ data: chunk }),
  );
  await insertInChunks(notifRows, SEED_COUNTS.BATCH_SIZE, (chunk) =>
    prisma.notification.createMany({ data: chunk }),
  );

  // Sync listings status
  const soldIds = listingSoldUpdates.filter((u) => u.status === ListingStatus.SOLD);
  await insertInChunks(soldIds, 200, (chunk) =>
    Promise.all(
      chunk.map((u) =>
        prisma.listing.update({
          where: { id: u.id },
          data: { status: ListingStatus.SOLD, soldAt: u.soldAt },
        }),
      ),
    ),
  );

  // Sync vouchers usedCount
  for (const [voucherId, count] of voucherUsedCount.entries()) {
    await prisma.voucher.update({
      where: { id: voucherId },
      data: { usedCount: count },
    });
  }

  // Sync wallets & sample withdrawals (~40 lệnh rút tiền)
  const wallets = await prisma.wallet.findMany({ select: { id: true, userId: true } });
  const walletIdByUser = new Map(wallets.map((w) => [w.userId, w.id]));
  const banks = ['Vietcombank', 'Techcombank', 'MB Bank', 'ACB', 'TPBank'];

  for (const [userId, avail] of walletAvailable.entries()) {
    const pend = walletPending.get(userId) ?? 0;
    let remaining = avail;
    const wId = walletIdByUser.get(userId);
    if (wId && remaining >= 200000 && withdrawalRows.length < 40 && rng.bool(0.45)) {
      const withdrawAmt = Math.min(remaining, Math.round((remaining * 0.4) / 10000) * 10000);
      const wStatus = rng.bool(0.75) ? WithdrawalStatus.APPROVED : WithdrawalStatus.PENDING;
      const wAt = randomDateBetween(rng, new Date('2026-09-01T00:00:00+07:00'), SEED_RANGE.END);
      withdrawalRows.push({
        walletId: wId,
        amount: withdrawAmt,
        bankName: rng.pick(banks),
        bankAccount: String(rng.int(1000000000, 9999999999)),
        accountName: userById.get(userId)?.fullName.toUpperCase() || 'NGUYEN VAN A',
        status: wStatus,
        reviewedById: wStatus === WithdrawalStatus.APPROVED ? admin.id : null,
        reviewedAt: wStatus === WithdrawalStatus.APPROVED ? addHours(wAt, 6) : null,
        createdAt: wAt,
      });
      if (wStatus === WithdrawalStatus.APPROVED) {
        remaining -= withdrawAmt;
        auditRows.push({
          actorId: admin.id,
          action: 'APPROVE_WITHDRAWAL',
          entity: 'Withdrawal',
          entityId: String(wId),
          after: { amount: withdrawAmt },
          ip: '118.69.10.22',
          createdAt: addHours(wAt, 6),
        });
      }
    }
    await prisma.wallet.update({
      where: { userId },
      data: { available: remaining, pending: pend },
    });
  }

  for (const [userId, pend] of walletPending.entries()) {
    if (walletAvailable.has(userId)) continue;
    await prisma.wallet.update({
      where: { userId },
      data: { pending: pend },
    });
  }

  if (withdrawalRows.length > 0) {
    await prisma.withdrawal.createMany({ data: withdrawalRows });
  }

  // Sync greenPoints & seller reputation/riskFlag
  for (const [userId, pts] of greenPointsByUser.entries()) {
    await prisma.user.update({
      where: { id: userId },
      data: { greenPoints: pts },
    });
  }

  for (const [sellerId, ratings] of sellerRatings.entries()) {
    const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length;
    const lost = sellerDisputeLost.get(sellerId) ?? 0;
    const riskFlag = lost >= BR.RISK_DISPUTE_LOST_30D;
    await prisma.user.update({
      where: { id: sellerId },
      data: {
        reputationScore: Number(Math.max(1.5, Math.min(5, avg - lost * 0.15)).toFixed(2)),
        riskFlag,
      },
    });
  }

  console.log(
    `  [orders] ${orderSeq - 1} orders (${releasedCount} released, ${disputeCount} disputes, ${reviewRows.length} reviews, ${withdrawalRows.length} withdrawals)`,
  );

  return { purchaseOrders, auditRows };
}
