import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  EscrowStatus,
  LedgerAccount,
  PaymentProvider,
  Prisma,
} from '@prisma/client';
import { BR } from '@reloop/shared';
import { LedgerEntryInput, LedgerService } from '../ledger/ledger.service';

export interface HoldEscrowOrderInput {
  id: number;
  code: string;
  buyerId: number;
  total: number;
}

export interface ReleaseEscrowResult {
  sellerNet: number;
  commission: number;
  commissionRate: number;
  platformFee: number;
  voucherSubsidy: number;
  releasedAt: Date;
}

export interface RefundEscrowResult {
  refundedAmount: number;
  status: EscrowStatus;
  releasedAt: Date;
}

@Injectable()
export class EscrowService {
  constructor(private readonly ledgerService: LedgerService) {}

  async holdOnOrderPaid(
    order: HoldEscrowOrderInput,
    provider: PaymentProvider,
    tx: Prisma.TransactionClient,
  ) {
    const existing = await tx.escrow.findUnique({
      where: { orderId: order.id },
    });
    if (existing) {
      return existing;
    }

    const escrow = await tx.escrow.create({
      data: {
        orderId: order.id,
        amountHeld: order.total,
        refundedAmount: 0,
        status: EscrowStatus.HELD,
      },
    });

    const sourceAccount =
      provider === PaymentProvider.WALLET
        ? LedgerAccount.BUYER_WALLET
        : LedgerAccount.BUYER_EXTERNAL;

    await this.ledgerService.post(
      `HOLD_${order.code}`,
      [
        {
          escrowId: escrow.id,
          userId: order.buyerId,
          account: sourceAccount,
          debit: order.total,
          credit: 0,
          memo: `Thanh toán đơn ${order.code} qua ${provider}`,
        },
        {
          escrowId: escrow.id,
          userId: order.buyerId,
          account: LedgerAccount.ESCROW_HOLDING,
          debit: 0,
          credit: order.total,
          memo: `Giữ tiền ký quỹ Escrow cho đơn ${order.code}`,
        },
      ],
      tx,
    );

    return escrow;
  }

  async release(
    orderId: number,
    tx: Prisma.TransactionClient,
  ): Promise<ReleaseEscrowResult> {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        escrow: true,
        seller: { select: { id: true, createdAt: true } },
      },
    });

    if (!order || !order.escrow) {
      throw new NotFoundException({
        code: 'ESCROW_NOT_FOUND',
        message: 'Không tìm thấy khoản ký quỹ của đơn hàng',
      });
    }

    if (order.escrow.status !== EscrowStatus.HELD) {
      throw new ConflictException({
        code: 'ESCROW_NOT_HELD',
        message: `Khoản ký quỹ không ở trạng thái đang giữ (${order.escrow.status})`,
      });
    }

    const sellerAgeDays = Math.max(
      0,
      (order.createdAt.getTime() - order.seller.createdAt.getTime()) /
        (24 * 60 * 60 * 1000),
    );
    const commissionRate =
      sellerAgeDays < BR.NEW_SELLER_DAYS
        ? BR.NEW_SELLER_COMMISSION_RATE
        : BR.COMMISSION_RATE;
    const commission = Math.round(order.subtotal * commissionRate);
    const sellerNet = order.subtotal + order.shippingFee - commission;
    const platformFee = commission + order.protectionFee;
    const escrowRemaining = order.escrow.amountHeld - order.escrow.refundedAmount;
    const voucherSubsidy = sellerNet + platformFee - escrowRemaining;

    if (voucherSubsidy < 0 || escrowRemaining <= 0 || sellerNet < 0) {
      throw new InternalServerErrorException({
        code: 'ESCROW_CALC_INVALID',
        message: `Sai lệch số liệu giải ngân đơn ${order.code}: escrow=${escrowRemaining}, sellerNet=${sellerNet}, platformFee=${platformFee}`,
      });
    }

    const entries: LedgerEntryInput[] = [
      {
        escrowId: order.escrow.id,
        userId: order.sellerId,
        account: LedgerAccount.ESCROW_HOLDING,
        debit: escrowRemaining,
        credit: 0,
        memo: `Giải ngân ký quỹ đơn ${order.code}`,
      },
    ];

    if (voucherSubsidy > 0) {
      entries.push({
        escrowId: order.escrow.id,
        userId: null,
        account: LedgerAccount.PLATFORM_REVENUE,
        debit: voucherSubsidy,
        credit: 0,
        memo: `Tài trợ voucher đơn ${order.code}`,
      });
    }

    entries.push(
      {
        escrowId: order.escrow.id,
        userId: order.sellerId,
        account: LedgerAccount.SELLER_WALLET,
        debit: 0,
        credit: sellerNet,
        memo: `Nhận tiền bán hàng đơn ${order.code}`,
      },
      {
        escrowId: order.escrow.id,
        userId: null,
        account: LedgerAccount.PLATFORM_REVENUE,
        debit: 0,
        credit: platformFee,
        memo: `Phí hoa hồng & bảo vệ đơn ${order.code}`,
      },
    );

    await this.ledgerService.post(`REL_${order.code}`, entries, tx);

    const releasedAt = new Date();

    await tx.escrow.update({
      where: { id: order.escrow.id },
      data: {
        status: EscrowStatus.RELEASED,
        releasedAt,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        commissionRate,
        commission,
      },
    });

    await tx.wallet.upsert({
      where: { userId: order.sellerId },
      create: {
        userId: order.sellerId,
        available: 0,
        pending: sellerNet,
      },
      update: {
        pending: { increment: sellerNet },
      },
    });

    return {
      sellerNet,
      commission,
      commissionRate,
      platformFee,
      voucherSubsidy,
      releasedAt,
    };
  }

  async refund(
    orderId: number,
    amount: number,
    tx: Prisma.TransactionClient,
    note?: string,
  ): Promise<RefundEscrowResult> {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { escrow: true },
    });

    if (!order || !order.escrow) {
      throw new NotFoundException({
        code: 'ESCROW_NOT_FOUND',
        message: 'Không tìm thấy khoản ký quỹ của đơn hàng',
      });
    }

    if (order.escrow.status !== EscrowStatus.HELD) {
      throw new ConflictException({
        code: 'ESCROW_NOT_HELD',
        message: `Khoản ký quỹ không ở trạng thái đang giữ (${order.escrow.status})`,
      });
    }

    const roundedAmount = Math.round(amount);
    const remaining = order.escrow.amountHeld - order.escrow.refundedAmount;

    if (roundedAmount <= 0 || roundedAmount > remaining) {
      throw new BadRequestException({
        code: 'INVALID_REFUND_AMOUNT',
        message: `Số tiền hoàn (${roundedAmount}) không hợp lệ (tối đa ${remaining})`,
      });
    }

    const isFull = order.escrow.refundedAmount + roundedAmount === order.escrow.amountHeld;
    const prefix = isFull ? 'REF_' : 'PART_';
    const memoSuffix = note ? `: ${note}` : '';

    await this.ledgerService.post(
      `${prefix}${order.code}`,
      [
        {
          escrowId: order.escrow.id,
          userId: order.buyerId,
          account: LedgerAccount.ESCROW_HOLDING,
          debit: roundedAmount,
          credit: 0,
          memo: `Hoàn tiền ký quỹ đơn ${order.code}${memoSuffix}`,
        },
        {
          escrowId: order.escrow.id,
          userId: order.buyerId,
          account: LedgerAccount.BUYER_WALLET,
          debit: 0,
          credit: roundedAmount,
          memo: `Hoàn tiền về ví ReLoop đơn ${order.code}`,
        },
      ],
      tx,
    );

    await tx.wallet.upsert({
      where: { userId: order.buyerId },
      create: {
        userId: order.buyerId,
        available: roundedAmount,
        pending: 0,
      },
      update: {
        available: { increment: roundedAmount },
      },
    });

    const releasedAt = new Date();
    const status = isFull ? EscrowStatus.REFUNDED : EscrowStatus.PARTIAL_REFUNDED;

    await tx.escrow.update({
      where: { id: order.escrow.id },
      data: {
        refundedAmount: { increment: roundedAmount },
        status,
        releasedAt,
      },
    });

    return {
      refundedAmount: roundedAmount,
      status,
      releasedAt,
    };
  }
}

