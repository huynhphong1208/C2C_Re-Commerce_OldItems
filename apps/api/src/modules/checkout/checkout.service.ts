import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  ListingStatus,
  OfferStatus,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { BR, DOMAIN_EVENTS } from '@reloop/shared';
import * as crypto from 'crypto';
import { UAParser } from 'ua-parser-js';
import {
  IShippingService,
  SHIPPING_SERVICE,
} from '../../contracts/shipping.contract';
import {
  IVoucherService,
  VOUCHER_SERVICE,
} from '../../contracts/voucher.contract';
import { PrismaService } from '../../prisma/prisma.service';
import { isListingAvailableForCheckout } from '../cart/cart.service';
import { EscrowService } from '../escrow/escrow.service';
import { PaymentsService } from '../payments/payments.service';
import { PayosService } from '../payments/payos.service';
import { VnpayService } from '../payments/vnpay.service';
import { CheckoutQuoteDto, CreateCheckoutDto } from './dto/checkout.dto';

export interface UtmMeta {
  source?: string | null;
  medium?: string | null;
  campaign?: string | null;
}

export function calcProtectionFee(subtotal: number): number {
  const raw = Math.round(subtotal * BR.PROTECTION_FEE.RATE);
  return Math.min(BR.PROTECTION_FEE.MAX, Math.max(BR.PROTECTION_FEE.MIN, raw));
}

function generatePaymentCode(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PAY${y}${m}${d}${rand}`;
}

function generateOrderCode(seq: number): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `RL${y}${m}${d}${seq}${rand}`;
}

function detectDevice(ua?: string | null): string {
  if (!ua) return 'desktop';
  const type = new UAParser(ua).getDevice().type;
  if (type === 'mobile') return 'mobile';
  if (type === 'tablet') return 'tablet';
  return 'desktop';
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly escrowService: EscrowService,
    private readonly paymentsService: PaymentsService,
    private readonly vnpayService: VnpayService,
    private readonly payosService: PayosService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(SHIPPING_SERVICE) private readonly shippingService: IShippingService,
    @Inject(VOUCHER_SERVICE) private readonly voucherService: IVoucherService,
  ) {}

  private async prepareGroups(
    userId: number,
    addressId: number,
    voucherCode?: string,
    selectedListingIds?: number[],
  ) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!address) {
      throw new NotFoundException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'Không tìm thấy địa chỉ giao hàng',
      });
    }

    const cartItems = await this.prisma.cartItem.findMany({
      where: {
        userId,
        ...(selectedListingIds && selectedListingIds.length > 0
          ? { listingId: { in: selectedListingIds } }
          : {}),
      },
      include: {
        listing: {
          include: {
            images: { orderBy: { position: 'asc' }, take: 1 },
            seller: {
              select: {
                id: true,
                username: true,
                fullName: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (cartItems.length === 0) {
      throw new BadRequestException({
        code: 'CART_EMPTY',
        message: 'Giỏ hàng chưa có sản phẩm nào để thanh toán',
      });
    }

    const now = new Date();
    const offerIds = cartItems
      .map((i) => i.offerId)
      .filter((id): id is number => typeof id === 'number');
    const offers =
      offerIds.length > 0
        ? await this.prisma.offer.findMany({
            where: { id: { in: offerIds }, buyerId: userId },
          })
        : [];
    const offerMap = new Map(offers.map((o) => [o.id, o]));

    for (const ci of cartItems) {
      if (ci.listing.sellerId === userId) {
        throw new BadRequestException({
          code: 'CANNOT_BUY_OWN_LISTING',
          message: 'Bạn không thể mua sản phẩm của chính mình',
        });
      }
      if (
        !isListingAvailableForCheckout(
          ci.listing.status,
          ci.listing.reservedUntil,
          now,
        )
      ) {
        throw new ConflictException({
          code: 'LISTING_NOT_AVAILABLE',
          message: `Sản phẩm "${ci.listing.title}" đã có người mua hoặc đang được giữ hàng`,
        });
      }
    }

    const bySeller = new Map<
      number,
      {
        seller: (typeof cartItems)[number]['listing']['seller'];
        items: Array<{
          listingId: number;
          title: string;
          imageUrl: string | null;
          price: number;
          weightG: number;
          lat: number;
          lng: number;
          offerId: number | null;
        }>;
      }
    >();

    for (const ci of cartItems) {
      const l = ci.listing;
      let price = l.price;
      let offerId: number | null = null;
      if (ci.offerId) {
        const offer = offerMap.get(ci.offerId);
        if (
          offer &&
          offer.listingId === l.id &&
          offer.status === OfferStatus.ACCEPTED &&
          (!offer.expiresAt || offer.expiresAt > now)
        ) {
          price = offer.counterAmount ?? offer.amount;
          offerId = offer.id;
        }
      }

      if (!bySeller.has(l.sellerId)) {
        bySeller.set(l.sellerId, { seller: l.seller, items: [] });
      }
      bySeller.get(l.sellerId)!.items.push({
        listingId: l.id,
        title: l.title,
        imageUrl: l.images[0]?.url ?? null,
        price,
        weightG: l.weightG,
        lat: l.lat,
        lng: l.lng,
        offerId,
      });
    }

    const orders = Array.from(bySeller.values()).map((group) => {
      const subtotal = group.items.reduce((s, i) => s + i.price, 0);
      const totalWeightG = group.items.reduce((s, i) => s + i.weightG, 0);
      const firstItem = group.items[0];
      const ship = this.shippingService.quote(
        { lat: firstItem.lat, lng: firstItem.lng },
        { lat: address.lat, lng: address.lng },
        totalWeightG,
      );
      const protectionFee = calcProtectionFee(subtotal);
      const sellerAgeDays =
        (now.getTime() - group.seller.createdAt.getTime()) / (24 * 60 * 60 * 1000);
      const commissionRate =
        sellerAgeDays < BR.NEW_SELLER_DAYS
          ? BR.NEW_SELLER_COMMISSION_RATE
          : BR.COMMISSION_RATE;

      return {
        seller: {
          id: group.seller.id,
          username: group.seller.username,
          fullName: group.seller.fullName,
        },
        items: group.items,
        subtotal,
        shippingFee: ship.fee,
        shippingDistanceKm: ship.distanceKm,
        shippingZone: ship.zone,
        protectionFee,
        commissionRate,
        discount: 0,
        total: subtotal + ship.fee + protectionFee,
      };
    });

    const totalSubtotal = orders.reduce((s, o) => s + o.subtotal, 0);
    const totalShipping = orders.reduce((s, o) => s + o.shippingFee, 0);
    const totalProtection = orders.reduce((s, o) => s + o.protectionFee, 0);

    let voucherResult: {
      code: string;
      valid: boolean;
      voucherId?: number;
      discount: number;
      reason?: string;
    } | null = null;

    if (voucherCode && voucherCode.trim()) {
      const code = voucherCode.trim().toUpperCase();
      const q = await this.voucherService.quote({
        code,
        userId,
        subtotal: totalSubtotal,
        shippingFee: totalShipping,
        sellerId: orders.length === 1 ? orders[0].seller.id : undefined,
      });
      voucherResult = { code, ...q };

      if (q.valid && q.discount > 0) {
        // BR-34: phân bổ giảm giá theo tỷ lệ subtotal, KHÔNG áp lên phí bảo vệ
        let remaining = q.discount;
        for (let i = 0; i < orders.length; i++) {
          const o = orders[i];
          const share =
            i === orders.length - 1
              ? remaining
              : Math.min(
                  remaining,
                  Math.round((q.discount * o.subtotal) / totalSubtotal),
                );
          const capped = Math.min(share, o.subtotal + o.shippingFee);
          o.discount = capped;
          o.total = Math.max(0, o.subtotal + o.shippingFee + o.protectionFee - capped);
          remaining -= capped;
        }
      }
    }

    const totalDiscount = orders.reduce((s, o) => s + o.discount, 0);
    const grandTotal = orders.reduce((s, o) => s + o.total, 0);

    return {
      address,
      orders,
      summary: {
        subtotal: totalSubtotal,
        shippingFee: totalShipping,
        protectionFee: totalProtection,
        discount: totalDiscount,
        grandTotal,
      },
      voucher: voucherResult,
      listingIds: cartItems.map((ci) => ci.listingId),
    };
  }

  async quote(userId: number, dto: CheckoutQuoteDto) {
    const prepared = await this.prepareGroups(
      userId,
      dto.addressId,
      dto.voucherCode,
      dto.listingIds,
    );
    return prepared;
  }

  async createCheckout(
    userId: number,
    dto: CreateCheckoutDto,
    meta: { ip: string; userAgent?: string | null; utm?: UtmMeta },
  ) {
    if (dto.acceptedEscrowTerms === false) {
      throw new BadRequestException({
        code: 'ESCROW_TERMS_REQUIRED',
        message: 'Vui lòng đồng ý điều khoản bảo vệ ký quỹ Escrow trước khi thanh toán',
      });
    }

    const prepared = await this.prepareGroups(
      userId,
      dto.addressId,
      dto.voucherCode,
      dto.listingIds,
    );

    if (dto.voucherCode && prepared.voucher && !prepared.voucher.valid) {
      throw new BadRequestException({
        code: 'VOUCHER_INVALID',
        message: prepared.voucher.reason || 'Mã giảm giá không hợp lệ',
      });
    }

    const sortedIds = [...prepared.listingIds].sort((a, b) => a - b);
    const now = new Date();
    const reservedUntil = new Date(
      now.getTime() + BR.RESERVE_MINUTES * 60 * 1000,
    );
    const paymentCode = generatePaymentCode();
    const deviceType = detectDevice(meta.userAgent);
    const addressSnapshot = {
      receiverName: prepared.address.receiverName,
      phone: prepared.address.phone,
      province: prepared.address.province,
      district: prepared.address.district,
      ward: prepared.address.ward,
      street: prepared.address.street,
      lat: prepared.address.lat,
      lng: prepared.address.lng,
    };

    const txResult = await this.prisma.$transaction(
      async (tx) => {
        // BR-31: khóa hàng theo thứ tự id ASC chống bán trùng & deadlock
        const locked = await tx.$queryRaw<
          Array<{ id: number; status: ListingStatus; reservedUntil: Date | null; sellerId: number }>
        >`
          SELECT id, status, "reservedUntil", "sellerId"
          FROM "Listing"
          WHERE id IN (${Prisma.join(sortedIds)})
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (locked.length !== sortedIds.length) {
          throw new ConflictException({
            code: 'LISTING_NOT_AVAILABLE',
            message: 'Một số sản phẩm không còn tồn tại',
          });
        }

        const unavailable = locked.filter(
          (row) => !isListingAvailableForCheckout(row.status, row.reservedUntil, now),
        );
        if (unavailable.length > 0) {
          throw new ConflictException({
            code: 'LISTING_NOT_AVAILABLE',
            message: 'Sản phẩm vừa có người khác đặt mua, vui lòng kiểm tra lại giỏ hàng',
          });
        }

        await tx.listing.updateMany({
          where: { id: { in: sortedIds } },
          data: {
            status: ListingStatus.RESERVED,
            reservedUntil,
          },
        });

        const payment = await tx.payment.create({
          data: {
            code: paymentCode,
            buyerId: userId,
            provider: dto.provider,
            amount: prepared.summary.grandTotal,
            status: PaymentStatus.PENDING,
          },
        });

        const createdOrders: Array<{
          id: number;
          code: string;
          buyerId: number;
          sellerId: number;
          total: number;
        }> = [];
        const offerIdsToUse: number[] = [];

        for (let i = 0; i < prepared.orders.length; i++) {
          const g = prepared.orders[i];
          const orderCode = generateOrderCode(i + 1);
          const order = await tx.order.create({
            data: {
              code: orderCode,
              paymentId: payment.id,
              buyerId: userId,
              sellerId: g.seller.id,
              addressSnapshot,
              province: prepared.address.province,
              subtotal: g.subtotal,
              shippingFee: g.shippingFee,
              protectionFee: g.protectionFee,
              discount: g.discount,
              commissionRate: g.commissionRate,
              commission: Math.round(g.subtotal * g.commissionRate),
              total: g.total,
              status: OrderStatus.PENDING_PAYMENT,
              voucherCode: prepared.voucher?.valid ? prepared.voucher.code : null,
              utmSource: meta.utm?.source || 'direct',
              utmMedium: meta.utm?.medium || null,
              utmCampaign: meta.utm?.campaign || null,
              deviceType,
              items: {
                create: g.items.map((item) => {
                  if (item.offerId) offerIdsToUse.push(item.offerId);
                  return {
                    listingId: item.listingId,
                    titleSnapshot: item.title,
                    priceSnapshot: item.price,
                    offerId: item.offerId,
                  };
                }),
              },
              history: {
                create: {
                  fromStatus: null,
                  toStatus: OrderStatus.PENDING_PAYMENT,
                  actorId: userId,
                  note: 'Tạo đơn hàng và khóa sản phẩm 15 phút',
                },
              },
            },
          });

          createdOrders.push({
            id: order.id,
            code: order.code,
            buyerId: order.buyerId,
            sellerId: order.sellerId,
            total: order.total,
          });
        }

        if (prepared.voucher?.valid && prepared.voucher.voucherId) {
          await this.voucherService.consume(
            prepared.voucher.voucherId,
            userId,
            payment.id,
            prepared.summary.discount,
            tx,
          );
        }

        await tx.cartItem.deleteMany({
          where: {
            userId,
            listingId: { in: sortedIds },
          },
        });

        // Thanh toán bằng Ví ReLoop → trừ tiền & vào Escrow ngay trong cùng tx
        let walletPaid = false;
        if (dto.provider === PaymentProvider.WALLET) {
          const updatedWallet = await tx.$executeRaw`
            UPDATE "Wallet"
            SET "available" = "available" - ${payment.amount}
            WHERE "userId" = ${userId}
              AND "available" >= ${payment.amount}
          `;
          if (Number(updatedWallet) !== 1) {
            throw new BadRequestException({
              code: 'INSUFFICIENT_WALLET_BALANCE',
              message: 'Số dư Ví ReLoop không đủ để thanh toán đơn hàng này',
            });
          }

          const shipDeadline = new Date(
            now.getTime() + BR.SHIP_DEADLINE_HOURS * 60 * 60 * 1000,
          );

          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SUCCESS,
              providerTxnId: `WALLET-${payment.code}`,
              signatureValid: true,
              paidAt: now,
            },
          });

          for (const order of createdOrders) {
            await tx.order.update({
              where: { id: order.id },
              data: {
                status: OrderStatus.PAID_HELD,
                shipDeadline,
              },
            });
            await tx.orderStatusHistory.create({
              data: {
                orderId: order.id,
                fromStatus: OrderStatus.PENDING_PAYMENT,
                toStatus: OrderStatus.PAID_HELD,
                actorId: userId,
                note: 'Thanh toán thành công bằng Ví ReLoop, tiền đã vào Escrow',
              },
            });
            await this.escrowService.holdOnOrderPaid(
              order,
              PaymentProvider.WALLET,
              tx,
            );
          }

          await tx.listing.updateMany({
            where: { id: { in: sortedIds } },
            data: {
              status: ListingStatus.SOLD,
              soldAt: now,
              reservedUntil: null,
            },
          });

          if (offerIdsToUse.length > 0) {
            await tx.offer.updateMany({
              where: { id: { in: offerIdsToUse } },
              data: { status: OfferStatus.USED },
            });
          }

          walletPaid = true;
        }

        return { payment, createdOrders, walletPaid };
      },
      { isolationLevel: 'ReadCommitted' },
    );

    if (txResult.walletPaid) {
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_PAID, {
        orderIds: txResult.createdOrders.map((o) => o.id),
        paymentId: txResult.payment.id,
        buyerId: userId,
        sellerIds: Array.from(
          new Set(txResult.createdOrders.map((o) => o.sellerId)),
        ),
        amount: txResult.payment.amount,
        utmSource: meta.utm?.source || 'direct',
      });

      return {
        paymentCode: txResult.payment.code,
        provider: dto.provider,
        amount: txResult.payment.amount,
        paid: true,
        orderCodes: txResult.createdOrders.map((o) => o.code),
        reservedUntil,
      };
    }

    if (dto.provider === PaymentProvider.VNPAY) {
      const vnp = this.vnpayService.createPaymentUrl(
        { code: txResult.payment.code, amount: txResult.payment.amount },
        meta.ip,
      );
      return {
        paymentCode: txResult.payment.code,
        provider: dto.provider,
        amount: txResult.payment.amount,
        paid: false,
        paymentUrl: vnp.url,
        mock: vnp.mock,
        orderCodes: txResult.createdOrders.map((o) => o.code),
        reservedUntil,
      };
    }

    const payos = await this.payosService.createPaymentLink({
      code: txResult.payment.code,
      amount: txResult.payment.amount,
      orderCodeInt: txResult.payment.id * 1000 + Math.floor(Math.random() * 999),
      description: txResult.payment.code,
    });

    return {
      paymentCode: txResult.payment.code,
      provider: dto.provider,
      amount: txResult.payment.amount,
      paid: false,
      checkoutUrl: payos.checkoutUrl,
      qrCode: payos.qrCode,
      mock: payos.mock,
      orderCodes: txResult.createdOrders.map((o) => o.code),
      reservedUntil,
    };
  }

  // Cron mỗi phút: hủy các payment PENDING quá hạn 15 phút giữ hàng và trả listing về ACTIVE
  @Cron(CronExpression.EVERY_MINUTE)
  async releaseExpiredReservations() {
    const cutoff = new Date(Date.now() - BR.RESERVE_MINUTES * 60 * 1000);
    const expired = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.PENDING,
        createdAt: { lt: cutoff },
      },
      select: { code: true },
      take: 50,
    });

    for (const p of expired) {
      await this.paymentsService
        .failPayment(p.code, 'EXPIRED_RESERVATION')
        .catch(() => undefined);
    }
  }
}

