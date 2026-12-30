import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { LedgerAccount, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface LedgerEntryInput {
  escrowId?: number | null;
  userId?: number | null;
  account: LedgerAccount;
  debit?: number;
  credit?: number;
  memo: string;
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async post(
    txnGroup: string,
    entries: LedgerEntryInput[],
    tx?: Prisma.TransactionClient,
  ) {
    if (!txnGroup || entries.length < 2) {
      throw new InternalServerErrorException({
        code: 'LEDGER_INVALID_ENTRIES',
        message: 'Bút toán sổ cái kép phải có ít nhất 2 dòng',
      });
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const entry of entries) {
      const debit = Math.round(entry.debit ?? 0);
      const credit = Math.round(entry.credit ?? 0);
      if (debit < 0 || credit < 0) {
        throw new InternalServerErrorException({
          code: 'LEDGER_NEGATIVE_AMOUNT',
          message: 'Số tiền Nợ/Có trên sổ cái không được âm',
        });
      }
      totalDebit += debit;
      totalCredit += credit;
    }

    if (totalDebit <= 0 || totalDebit !== totalCredit) {
      throw new InternalServerErrorException({
        code: 'LEDGER_UNBALANCED',
        message: `Sổ cái không cân bằng ở nhóm ${txnGroup}: Nợ=${totalDebit}, Có=${totalCredit}`,
      });
    }

    const client = tx ?? this.prisma;
    await client.ledgerEntry.createMany({
      data: entries.map((e) => ({
        txnGroup,
        escrowId: e.escrowId ?? null,
        userId: e.userId ?? null,
        account: e.account,
        debit: Math.round(e.debit ?? 0),
        credit: Math.round(e.credit ?? 0),
        memo: e.memo,
      })),
    });

    return { txnGroup, total: totalDebit };
  }

  async reconcile() {
    const [groups, escrowLedgerAgg, heldEscrows] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({
        by: ['txnGroup'],
        _sum: { debit: true, credit: true },
      }),
      this.prisma.ledgerEntry.aggregate({
        where: { account: LedgerAccount.ESCROW_HOLDING },
        _sum: { debit: true, credit: true },
      }),
      this.prisma.escrow.findMany({
        where: { status: 'HELD' },
        select: { amountHeld: true, refundedAmount: true },
      }),
    ]);

    const unbalancedGroups = groups
      .filter((g) => (g._sum.debit ?? 0) !== (g._sum.credit ?? 0))
      .map((g) => ({
        txnGroup: g.txnGroup,
        debit: g._sum.debit ?? 0,
        credit: g._sum.credit ?? 0,
      }));

    const ledgerEscrowBalance =
      (escrowLedgerAgg._sum.credit ?? 0) - (escrowLedgerAgg._sum.debit ?? 0);
    const heldEscrowSum = heldEscrows.reduce(
      (sum, e) => sum + (e.amountHeld - e.refundedAmount),
      0,
    );

    const balanced =
      unbalancedGroups.length === 0 && ledgerEscrowBalance === heldEscrowSum;

    return {
      status: balanced ? 'OK' : 'MISMATCH',
      checkedGroups: groups.length,
      unbalancedGroups,
      ledgerEscrowBalance,
      heldEscrowSum,
      difference: ledgerEscrowBalance - heldEscrowSum,
      checkedAt: new Date().toISOString(),
    };
  }
}

