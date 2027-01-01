import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ListingStatus, OrderStatus, Prisma } from '@prisma/client';
import { BR, DOMAIN_EVENTS } from '@reloop/shared';
import * as crypto from 'crypto';
import {
  IShippingService,
  SHIPPING_SERVICE,
} from '../../contracts/shipping.contract';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeReceiptVerifyCode } from '../documents/receipt-hmac.util';
import { EscrowService } from '../escrow/escrow.service';
import { LedgerService } from '../ledger/ledger.service';
import { ListOrdersQueryDto, ShipOrderDto } from './dto/orders.dto';
import { OrderStateMachine, scaleHoursToMs } from './order-state-machine';

const PENDING_SETTLE_MARKER = '[PENDING_24H]';

function generateTrackingCode(carrier: ShipOrderDto['carrier']): string {
  const prefix =
    carrier === 'GHN_MOCK' ? 'GHN' : carrier === 'GHTK_MOCK' ? 'GHTK' : 'MT';
  const digits = String(crypto.randomInt(1000000000, 9999999999));
  return `${prefix}${digits}`;
}

function generateHandoverToken(): string {
  return `HO_${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

function extractCoord(raw: unknown): { lat: number; lng: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stateMachine: OrderStateMachine,
    private readonly escrowService: EscrowService,
    private readonly ledgerService: LedgerService,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(SHIPPING_SERVICE) private readonly shippingService: IShippingService,
  ) {}

  async listOrders(userId: number, query: ListOrdersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;

    const baseWhere: Prisma.OrderWhereInput =
      query.role === 'buyer' ? { buyerId: userId } : { sellerId: userId };

    const where: Prisma.OrderWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q && query.q.trim()
        ? { code: { contains: query.q.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [orders, total, groupedCounts] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          items: {
            include: {
              listing: {
                select: {
                  id: true,
                  slug: true,
                  images: { orderBy: { position: 'asc' }, take: 1 },
                },
              },
            },
          },
          buyer: {
            select: { id: true, username: true, fullName: true, avatarUrl: true },
          },
          seller: {
            select: { id: true, username: true, fullName: true, avatarUrl: true },
          },
          escrow: {
            select: { status: true, amountHeld: true, refundedAmount: true },
          },
          shipment: {
            select: { carrier: true, trackingCode: true, shippedAt: true, deliveredAt: true },
          },
          payment: {
            select: { provider: true, status: true, paidAt: true },
          },
        },
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const counts: Record<string, number> = { ALL: 0 };
    for (const row of groupedCounts) {
      counts[row.status] = row._count._all;
      counts.ALL += row._count._all;
    }

    return {
      items: orders.map((o) => ({
        ...o,
        verifyCode: o.payment.paidAt
          ? computeReceiptVerifyCode(o.code, o.total, o.payment.paidAt)
          : null,
      })),
      counts,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getOrderByCode(code: string, userId: number, role: string) {
    const order = await this.prisma.order.findUnique({
      where: { code },
      include: {
        items: {
          include: {
            listing: {
              select: {
                id: true,
                slug: true,
                conditionGrade: true,
                weightG: true,
                images: { orderBy: { position: 'asc' }, take: 1 },
              },
            },
          },
        },
        buyer: {
          select: {
            id: true,
            username: true,
            fullName: true,
            phone: true,
            avatarUrl: true,
            reputationScore: true,
          },
        },
        seller: {
          select: {
            id: true,
            username: true,
            fullName: true,
            phone: true,
            avatarUrl: true,
            reputationScore: true,
            createdAt: true,
          },
        },
        payment: {
          select: {
            code: true,
            provider: true,
            status: true,
            paidAt: true,
          },
        },
        escrow: true,
        shipment: true,
        dispute: {
          select: {
            id: true,
            reason: true,
            status: true,
            refundAmount: true,
            createdAt: true,
            resolvedAt: true,
          },
        },
        history: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    if (
      order.buyerId !== userId &&
      order.sellerId !== userId &&
      role !== 'ADMIN'
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem đơn hàng này',
      });
    }

    const review = await this.prisma.review.findUnique({
      where: {
        orderId_authorId: {
          orderId: order.id,
          authorId: userId,
        },
      },
      select: { id: true, rating: true, createdAt: true },
    });

    const effectiveCommission =
      order.commission > 0
        ? order.commission
        : Math.round(order.subtotal * order.commissionRate);
    const estimatedSellerNet =
      order.subtotal + order.shippingFee - effectiveCommission;

    const verifyCode =
      order.payment.paidAt &&
      order.status !== OrderStatus.PENDING_PAYMENT &&
      order.status !== OrderStatus.CANCELLED
        ? computeReceiptVerifyCode(order.code, order.total, order.payment.paidAt)
        : null;

    return {
      ...order,
      verifyCode,
      hasReviewed: review !== null,
      review,
      estimatedSellerNet,
      effectiveCommission,
    };
  }

  async cancelByBuyer(code: string, buyerId: number, reason?: string) {
    const order = await this.prisma.order.findUnique({
      where: { code },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người mua của đơn hàng mới được phép hủy',
      });
    }

    const cleanReason = reason?.trim() || 'Người mua hủy đơn trước khi gửi hàng';
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.stateMachine.transition(
        order.id,
        OrderStatus.CANCELLED_REFUNDED,
        buyerId,
        cleanReason,
        tx,
        {
          cancelledAt: now,
          cancelReason: cleanReason,
        },
      );

      await this.escrowService.refund(
        order.id,
        order.total,
        tx,
        'Người mua hủy đơn',
      );

      const listingIds = order.items.map((i) => i.listingId);
      if (listingIds.length > 0) {
        await tx.listing.updateMany({
          where: { id: { in: listingIds } },
          data: { status: ListingStatus.ACTIVE, soldAt: null, reservedUntil: null },
        });
      }

      return next;
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_CANCELLED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      reason: cleanReason,
    });
    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      reason: cleanReason,
      refundAmount: order.total,
    });

    return updated;
  }

  async rejectBySeller(code: string, sellerId: number, reason?: string) {
    const order = await this.prisma.order.findUnique({
      where: { code },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }
    if (order.sellerId !== sellerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người bán của đơn hàng mới được phép từ chối',
      });
    }

    const cleanReason = reason?.trim() || 'Người bán từ chối đơn hàng';
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.stateMachine.transition(
        order.id,
        OrderStatus.CANCELLED_REFUNDED,
        sellerId,
        cleanReason,
        tx,
        {
          cancelledAt: now,
          cancelReason: cleanReason,
        },
      );

      await this.escrowService.refund(
        order.id,
        order.total,
        tx,
        'Người bán từ chối đơn',
      );

      const listingIds = order.items.map((i) => i.listingId);
      if (listingIds.length > 0) {
        await tx.listing.updateMany({
          where: { id: { in: listingIds } },
          data: { status: ListingStatus.ACTIVE, soldAt: null, reservedUntil: null },
        });
      }

      return next;
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_CANCELLED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      reason: cleanReason,
    });
    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      reason: cleanReason,
      refundAmount: order.total,
    });

    return updated;
  }

  async shipBySeller(code: string, sellerId: number, dto: ShipOrderDto) {
    const order = await this.prisma.order.findUnique({
      where: { code },
      include: {
        items: {
          include: {
            listing: { select: { lat: true, lng: true, weightG: true } },
          },
        },
        shipment: true,
      },
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }
    if (order.sellerId !== sellerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người bán của đơn hàng mới được xác nhận gửi hàng',
      });
    }

    const trackingCode = dto.trackingCode?.trim() || generateTrackingCode(dto.carrier);
    const handoverToken = generateHandoverToken();
    const totalWeightG =
      order.items.reduce((s, i) => s + (i.listing?.weightG ?? 300), 0) || 500;
    const firstListing = order.items[0]?.listing;
    const buyerCoord = extractCoord(order.addressSnapshot);
    const distanceKm =
      firstListing && buyerCoord
        ? this.shippingService.quote(
            { lat: firstListing.lat, lng: firstListing.lng },
            buyerCoord,
            totalWeightG,
          ).distanceKm
        : 5;

    const result = await this.prisma.$transaction(async (tx) => {
      const next = await this.stateMachine.transition(
        order.id,
        OrderStatus.SHIPPED,
        sellerId,
        `Đã giao đơn vị vận chuyển ${dto.carrier} (${trackingCode})`,
        tx,
      );

      const shipment = await tx.shipment.create({
        data: {
          orderId: order.id,
          carrier: dto.carrier,
          trackingCode,
          handoverToken,
          distanceKm,
          weightG: totalWeightG,
        },
      });

      return { order: next, shipment };
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_SHIPPED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
    });

    return result;
  }

  async markDeliveredByTracking(
    trackingCode: string,
    actorId: number | null = null,
  ) {
    const shipment = await this.prisma.shipment.findFirst({
      where: { trackingCode: trackingCode.trim() },
      include: { order: true },
    });
    if (!shipment) {
      throw new NotFoundException({
        code: 'SHIPMENT_NOT_FOUND',
        message: 'Không tìm thấy vận đơn',
      });
    }

    const now = new Date();
    const inspectionDeadline = new Date(
      now.getTime() + scaleHoursToMs(BR.INSPECTION_HOURS),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.stateMachine.transition(
        shipment.orderId,
        OrderStatus.DELIVERED,
        actorId,
        `Đơn hàng đã giao thành công (Webhook vận chuyển ${shipment.trackingCode})`,
        tx,
        {
          deliveredAt: now,
          inspectionDeadline,
        },
      );

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { deliveredAt: now },
      });

      return next;
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_DELIVERED, {
      orderId: shipment.orderId,
      buyerId: shipment.order.buyerId,
      sellerId: shipment.order.sellerId,
    });

    return updated;
  }

  async confirmHandoverByToken(token: string, buyerId: number) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { handoverToken: token.trim() },
      include: { order: true },
    });
    if (!shipment) {
      throw new NotFoundException({
        code: 'HANDOVER_TOKEN_NOT_FOUND',
        message: 'Mã QR bàn giao không hợp lệ',
      });
    }
    if (shipment.order.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không phải người mua của đơn hàng này',
      });
    }

    const now = new Date();
    const inspectionDeadline = new Date(
      now.getTime() + scaleHoursToMs(BR.INSPECTION_HOURS),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.stateMachine.transition(
        shipment.orderId,
        OrderStatus.DELIVERED,
        buyerId,
        'Người mua xác nhận bàn giao trực tiếp qua mã QR',
        tx,
        {
          deliveredAt: now,
          inspectionDeadline,
        },
      );

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { deliveredAt: now },
      });

      return next;
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_DELIVERED, {
      orderId: shipment.orderId,
      buyerId: shipment.order.buyerId,
      sellerId: shipment.order.sellerId,
    });

    return updated;
  }

  async confirmReceivedByBuyer(code: string, buyerId: number) {
    const order = await this.prisma.order.findUnique({
      where: { code },
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người mua của đơn hàng mới được xác nhận đã nhận hàng',
      });
    }

    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await this.stateMachine.transition(
        order.id,
        OrderStatus.COMPLETED,
        buyerId,
        'Người mua xác nhận đã nhận hàng và hài lòng',
        tx,
        { completedAt: now },
      );

      const releaseRes = await this.escrowService.release(order.id, tx);

      const releasedOrder = await this.stateMachine.transition(
        order.id,
        OrderStatus.RELEASED,
        null,
        `Giải ngân ${releaseRes.sellerNet.toLocaleString('vi-VN')}đ vào số dư chờ 24h ${PENDING_SETTLE_MARKER}`,
        tx,
        { releasedAt: now },
      );

      return { order: releasedOrder, release: releaseRes };
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_COMPLETED, {
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      subtotal: order.subtotal,
    });
    this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_RELEASED, {
      orderId: order.id,
      sellerId: order.sellerId,
      netAmount: result.release.sellerNet,
    });

    return result;
  }

  async autoCancelExpiredShipments(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.PAID_HELD,
        shipDeadline: { lte: now },
      },
      include: { items: true },
      take: 100,
    });

    let processed = 0;
    for (const order of expired) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await this.stateMachine.transition(
            order.id,
            OrderStatus.CANCELLED_REFUNDED,
            null,
            'Hệ thống tự động hủy & hoàn tiền do người bán quá hạn 48h gửi hàng',
            tx,
            {
              cancelledAt: now,
              cancelReason: 'SHIP_DEADLINE_EXPIRED',
            },
          );

          await this.escrowService.refund(
            order.id,
            order.total,
            tx,
            'Quá hạn 48h gửi hàng',
          );

          const listingIds = order.items.map((i) => i.listingId);
          if (listingIds.length > 0) {
            await tx.listing.updateMany({
              where: { id: { in: listingIds } },
              data: { status: ListingStatus.ACTIVE, soldAt: null, reservedUntil: null },
            });
          }

          const seller = await tx.user.findUnique({
            where: { id: order.sellerId },
            select: { reputationScore: true },
          });
          if (seller) {
            const nextScore = Math.max(
              0,
              Math.round((seller.reputationScore - 0.2) * 100) / 100,
            );
            await tx.user.update({
              where: { id: order.sellerId },
              data: { reputationScore: nextScore },
            });
          }
        });

        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_CANCELLED, {
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          reason: 'SHIP_DEADLINE_EXPIRED',
        });
        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          reason: 'SHIP_DEADLINE_EXPIRED',
          refundAmount: order.total,
        });
        processed++;
      } catch (err) {
        console.error(`[Cron] Failed autoCancelExpiredShipments order=${order.code}`, err);
      }
    }

    return processed;
  }

  async autoCompleteExpiredInspections(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.DELIVERED,
        inspectionDeadline: { lte: now },
      },
      take: 100,
    });

    let processed = 0;
    for (const order of expired) {
      try {
        const releaseRes = await this.prisma.$transaction(async (tx) => {
          await this.stateMachine.transition(
            order.id,
            OrderStatus.COMPLETED,
            null,
            'Hệ thống tự động hoàn tất sau 72h kiểm hàng không phát sinh khiếu nại',
            tx,
            { completedAt: now },
          );

          const rel = await this.escrowService.release(order.id, tx);

          await this.stateMachine.transition(
            order.id,
            OrderStatus.RELEASED,
            null,
            `Giải ngân ${rel.sellerNet.toLocaleString('vi-VN')}đ vào số dư chờ 24h ${PENDING_SETTLE_MARKER}`,
            tx,
            { releasedAt: now },
          );

          return rel;
        });

        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_COMPLETED, {
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          subtotal: order.subtotal,
        });
        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_RELEASED, {
          orderId: order.id,
          sellerId: order.sellerId,
          netAmount: releaseRes.sellerNet,
        });
        processed++;
      } catch (err) {
        console.error(`[Cron] Failed autoCompleteExpiredInspections order=${order.code}`, err);
      }
    }

    return processed;
  }

  async settlePendingWallets(): Promise<number> {
    const cutoff = new Date(Date.now() - scaleHoursToMs(BR.PAYOUT_HOLD_HOURS));

    const candidates = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.RELEASED,
        releasedAt: { lte: cutoff },
        history: {
          some: {
            note: { contains: PENDING_SETTLE_MARKER },
          },
        },
      },
      select: {
        id: true,
        code: true,
        sellerId: true,
        subtotal: true,
        shippingFee: true,
        commission: true,
      },
      take: 100,
    });

    if (candidates.length === 0) return 0;

    const alreadySettled = await this.prisma.auditLog.findMany({
      where: {
        action: 'WALLET_SETTLE',
        entity: 'Order',
        entityId: { in: candidates.map((c) => String(c.id)) },
      },
      select: { entityId: true },
    });
    const settledSet = new Set(alreadySettled.map((a) => a.entityId));

    let settledCount = 0;
    for (const order of candidates) {
      if (settledSet.has(String(order.id))) continue;

      const moved = await this.prisma.$transaction(async (tx) => {
        const walletRows = await tx.$queryRaw<
          Array<{ id: number; pending: number; available: number }>
        >`
          SELECT id, pending, available
          FROM "Wallet"
          WHERE "userId" = ${order.sellerId}
          FOR UPDATE
        `;
        if (walletRows.length === 0 || walletRows[0].pending <= 0) {
          return false;
        }

        const existingAudit = await tx.auditLog.findFirst({
          where: {
            action: 'WALLET_SETTLE',
            entity: 'Order',
            entityId: String(order.id),
          },
          select: { id: true },
        });
        if (existingAudit) return false;

        const sellerNet = order.subtotal + order.shippingFee - order.commission;
        const moveAmount = Math.min(walletRows[0].pending, Math.max(0, sellerNet));
        if (moveAmount <= 0) return false;

        await tx.wallet.update({
          where: { id: walletRows[0].id },
          data: {
            pending: { decrement: moveAmount },
            available: { increment: moveAmount },
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: null,
            action: 'WALLET_SETTLE',
            entity: 'Order',
            entityId: String(order.id),
            after: {
              orderCode: order.code,
              sellerId: order.sellerId,
              settledAmount: moveAmount,
            },
          },
        });

        return true;
      });

      if (moved) settledCount++;
    }

    return settledCount;
  }

  async reconcileLedgerAndAudit() {
    const result = await this.ledgerService.reconcile();
    await this.auditService.log({
      actorId: null,
      action: 'LEDGER_RECONCILE',
      entity: 'Ledger',
      entityId: result.status,
      after: result as unknown as Prisma.InputJsonValue,
    });
    return result;
  }

  async runScheduledJobsNow() {
    const cancelledExpiredShip = await this.autoCancelExpiredShipments();
    const completedExpiredInspect = await this.autoCompleteExpiredInspections();
    const settledWallets = await this.settlePendingWallets();
    const reconcile = await this.reconcileLedgerAndAudit();
    return {
      cancelledExpiredShip,
      completedExpiredInspect,
      settledWallets,
      reconcile,
    };
  }
}

