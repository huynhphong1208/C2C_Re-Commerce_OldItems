import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ListingStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { BR, DOMAIN_EVENTS } from '@reloop/shared';
import {
  IVoucherService,
  VOUCHER_SERVICE,
} from '../../contracts/voucher.contract';
import { PrismaService } from '../../prisma/prisma.service';
import { EscrowService } from '../escrow/escrow.service';

export interface ProcessPaymentSuccessInput {
  paymentCode: string;
  providerTxnId?: string;
  paidAmount: number;
  rawPayload?: Record<string, unknown>;
  signatureValid: boolean;
}

export interface ProcessPaymentResult {
  rspCode: '00' | '01' | '02' | '04' | '97' | '99';
  message: string;
  paymentCode?: string;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly escrowService: EscrowService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(VOUCHER_SERVICE) private readonly voucherService: IVoucherService,
  ) {}

  async processPaymentSuccess(
    input: ProcessPaymentSuccessInput,
  ): Promise<ProcessPaymentResult> {
    let paidEventPayload: {
      orderIds: number[];
      paymentId: number;
      buyerId: number;
      sellerIds: number[];
      amount: number;
      utmSource: string | null;
    } | null = null;

    const result = await this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{ id: number; status: PaymentStatus; amount: number; buyerId: number }>
      >`
        SELECT id, status, amount, "buyerId"
        FROM "Payment"
        WHERE code = ${input.paymentCode}
        FOR UPDATE
      `;

      if (lockedRows.length === 0) {
        return { rspCode: '01' as const, message: 'Order not found' };
      }

      const locked = lockedRows[0];

      // Idempotency: đã xử lý rồi → trả 02 để cổng không retry nữa
      if (locked.status !== PaymentStatus.PENDING) {
        return {
          rspCode: '02' as const,
          message: 'Order already confirmed',
          paymentCode: input.paymentCode,
        };
      }

      // Kiểm tra toàn vẹn số tiền thanh toán
      if (Math.round(input.paidAmount) !== locked.amount) {
        await tx.payment.update({
          where: { id: locked.id },
          data: {
            signatureValid: input.signatureValid,
            rawPayload: input.rawPayload as Prisma.InputJsonValue,
            failureReason: `AMOUNT_MISMATCH:${input.paidAmount}!=${locked.amount}`,
          },
        });
        return {
          rspCode: '04' as const,
          message: 'Invalid amount',
          paymentCode: input.paymentCode,
        };
      }

      const now = new Date();
      const shipDeadline = new Date(
        now.getTime() + BR.SHIP_DEADLINE_HOURS * 60 * 60 * 1000,
      );

      const payment = await tx.payment.update({
        where: { id: locked.id },
        data: {
          status: PaymentStatus.SUCCESS,
          providerTxnId: input.providerTxnId || undefined,
          signatureValid: input.signatureValid,
          rawPayload: input.rawPayload as Prisma.InputJsonValue,
          paidAt: now,
        },
        include: {
          orders: {
            include: { items: true },
          },
        },
      });

      const listingIds: number[] = [];
      const offerIds: number[] = [];

      for (const order of payment.orders) {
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
            fromStatus: order.status,
            toStatus: OrderStatus.PAID_HELD,
            actorId: null,
            note: `Thanh toán hợp lệ qua ${payment.provider}, tiền đã vào Escrow`,
          },
        });

        await this.escrowService.holdOnOrderPaid(order, payment.provider, tx);

        for (const item of order.items) {
          listingIds.push(item.listingId);
          if (item.offerId) offerIds.push(item.offerId);
        }
      }

      if (listingIds.length > 0) {
        await tx.listing.updateMany({
          where: { id: { in: listingIds } },
          data: {
            status: ListingStatus.SOLD,
            soldAt: now,
            reservedUntil: null,
          },
        });
      }

      if (offerIds.length > 0) {
        await tx.offer.updateMany({
          where: { id: { in: offerIds } },
          data: { status: 'USED' },
        });
      }

      paidEventPayload = {
        orderIds: payment.orders.map((o) => o.id),
        paymentId: payment.id,
        buyerId: payment.buyerId,
        sellerIds: Array.from(new Set(payment.orders.map((o) => o.sellerId))),
        amount: payment.amount,
        utmSource: payment.orders[0]?.utmSource ?? null,
      };

      return {
        rspCode: '00' as const,
        message: 'Confirm Success',
        paymentCode: input.paymentCode,
      };
    });

    if (paidEventPayload) {
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_PAID, paidEventPayload);
    }

    return result;
  }

  async failPayment(
    paymentCode: string,
    reason: string,
    rawPayload?: Record<string, unknown>,
  ): Promise<boolean> {
    let failedPaymentId: number | null = null;
    let cancelEvents: Array<{
      orderId: number;
      buyerId: number;
      sellerId: number;
      reason: string;
    }> = [];

    const changed = await this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{ id: number; status: PaymentStatus }>
      >`
        SELECT id, status
        FROM "Payment"
        WHERE code = ${paymentCode}
        FOR UPDATE
      `;
      if (lockedRows.length === 0) return false;
      const locked = lockedRows[0];
      if (locked.status !== PaymentStatus.PENDING) return false;

      const now = new Date();
      const payment = await tx.payment.update({
        where: { id: locked.id },
        data: {
          status: PaymentStatus.FAILED,
          failureReason: reason,
          ...(rawPayload
            ? { rawPayload: rawPayload as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          orders: { include: { items: true } },
        },
      });

      const listingIds: number[] = [];
      for (const order of payment.orders) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: now,
            cancelReason: reason,
          },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: order.status,
            toStatus: OrderStatus.CANCELLED,
            actorId: null,
            note: `Thanh toán thất bại/hết hạn: ${reason}`,
          },
        });
        for (const item of order.items) {
          listingIds.push(item.listingId);
        }
        cancelEvents.push({
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          reason,
        });
      }

      if (listingIds.length > 0) {
        await tx.listing.updateMany({
          where: {
            id: { in: listingIds },
            status: ListingStatus.RESERVED,
          },
          data: {
            status: ListingStatus.ACTIVE,
            reservedUntil: null,
          },
        });
      }

      failedPaymentId = payment.id;
      return true;
    });

    if (changed && failedPaymentId !== null) {
      await this.voucherService.release(failedPaymentId).catch(() => undefined);
      for (const ev of cancelEvents) {
        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_CANCELLED, ev);
      }
    }

    return changed;
  }

  async getPaymentForBuyer(code: string, userId: number, role: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { code },
      include: {
        orders: {
          include: {
            items: true,
            escrow: true,
            seller: {
              select: { id: true, username: true, fullName: true },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'Không tìm thấy giao dịch thanh toán',
      });
    }

    if (payment.buyerId !== userId && role !== 'ADMIN') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem giao dịch này',
      });
    }

    return payment;
  }
}

