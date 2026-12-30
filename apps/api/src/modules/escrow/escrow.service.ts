import { Injectable } from '@nestjs/common';
import {
  EscrowStatus,
  LedgerAccount,
  PaymentProvider,
  Prisma,
} from '@prisma/client';
import { LedgerService } from '../ledger/ledger.service';

export interface HoldEscrowOrderInput {
  id: number;
  code: string;
  buyerId: number;
  total: number;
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
}

