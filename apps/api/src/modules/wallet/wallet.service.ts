import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KycStatus,
  LedgerAccount,
  Prisma,
  WithdrawalStatus,
} from '@prisma/client';
import { BR } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import {
  CreateWithdrawalDto,
  ListWithdrawalsQueryDto,
  ReviewWithdrawalDto,
} from './dto/wallet.dto';

function startOfTodayVN(): Date {
  const now = new Date();
  const vnDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${vnDateStr}T00:00:00+07:00`);
}

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
  ) {}

  async getMyWallet(userId: number) {
    const [wallet, user, ledgerEntries] = await Promise.all([
      this.prisma.wallet.upsert({
        where: { userId },
        create: { userId, available: 0, pending: 0 },
        update: {},
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { kycStatus: true },
      }),
      this.prisma.ledgerEntry.findMany({
        where: {
          userId,
          account: {
            in: [
              LedgerAccount.SELLER_WALLET,
              LedgerAccount.BUYER_WALLET,
              LedgerAccount.PAYOUT_EXTERNAL,
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    const todayStart = startOfTodayVN();
    const [withdrawals, todayWithdrawCount] = await Promise.all([
      this.prisma.withdrawal.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.withdrawal.count({
        where: {
          walletId: wallet.id,
          createdAt: { gte: todayStart },
        },
      }),
    ]);

    return {
      available: wallet.available,
      pending: wallet.pending,
      kycStatus: user?.kycStatus ?? KycStatus.NONE,
      minWithdraw: BR.WITHDRAW.MIN,
      maxWithdrawPerDay: BR.WITHDRAW.MAX_PER_DAY,
      todayWithdrawCount,
      transactions: ledgerEntries,
      withdrawals,
    };
  }

  async requestWithdrawal(userId: number, dto: CreateWithdrawalDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });

    if (!user || user.kycStatus !== KycStatus.VERIFIED) {
      throw new ForbiddenException({
        code: 'KYC_REQUIRED',
        message: 'Bạn cần hoàn tất xác thực eKYC trước khi tạo lệnh rút tiền (BR-46)',
      });
    }

    const amount = Math.round(dto.amount);
    if (amount < BR.WITHDRAW.MIN) {
      throw new BadRequestException({
        code: 'WITHDRAW_BELOW_MIN',
        message: `Số tiền rút tối thiểu là ${BR.WITHDRAW.MIN.toLocaleString('vi-VN')}đ`,
      });
    }

    const todayStart = startOfTodayVN();

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { userId },
        create: { userId, available: 0, pending: 0 },
        update: {},
      });

      const lockedRows = await tx.$queryRaw<
        Array<{ id: number; available: number }>
      >`
        SELECT id, available
        FROM "Wallet"
        WHERE id = ${wallet.id}
        FOR UPDATE
      `;
      const currentAvailable = lockedRows[0]?.available ?? 0;

      const todayCount = await tx.withdrawal.count({
        where: {
          walletId: wallet.id,
          createdAt: { gte: todayStart },
        },
      });
      if (todayCount >= BR.WITHDRAW.MAX_PER_DAY) {
        throw new HttpException(
          {
            code: 'WITHDRAW_DAILY_LIMIT',
            message: `Bạn chỉ được tạo tối đa ${BR.WITHDRAW.MAX_PER_DAY} lệnh rút tiền mỗi ngày`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (amount > currentAvailable) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_BALANCE',
          message: `Số dư khả dụng không đủ (${currentAvailable.toLocaleString('vi-VN')}đ)`,
        });
      }

      // Giữ chỗ: trừ available ngay khi tạo lệnh rút
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { available: { decrement: amount } },
      });

      const withdrawal = await tx.withdrawal.create({
        data: {
          walletId: wallet.id,
          amount,
          bankName: dto.bankName.trim(),
          bankAccount: dto.bankAccount.trim(),
          accountName: dto.accountName.trim().toUpperCase(),
          status: WithdrawalStatus.PENDING,
        },
      });

      return withdrawal;
    });
  }

  async listAdminWithdrawals(query: ListWithdrawalsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;

    const where: Prisma.WithdrawalWhereInput = query.status
      ? { status: query.status }
      : {};

    const [items, total, grouped] = await Promise.all([
      this.prisma.withdrawal.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          wallet: {
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  username: true,
                  kycStatus: true,
                  riskFlag: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.withdrawal.count({ where }),
      this.prisma.withdrawal.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const counts: Record<string, number> = { ALL: 0 };
    for (const g of grouped) {
      counts[g.status] = g._count._all;
      counts.ALL += g._count._all;
    }

    return {
      items,
      counts,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async reviewWithdrawal(
    withdrawalId: number,
    adminId: number,
    dto: ReviewWithdrawalDto,
  ) {
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: number;
          walletId: number;
          amount: number;
          status: WithdrawalStatus;
        }>
      >`
        SELECT id, "walletId", amount, status
        FROM "Withdrawal"
        WHERE id = ${withdrawalId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException({
          code: 'WITHDRAWAL_NOT_FOUND',
          message: 'Không tìm thấy yêu cầu rút tiền',
        });
      }

      const w = locked[0];
      if (w.status !== WithdrawalStatus.PENDING) {
        throw new ConflictException({
          code: 'WITHDRAWAL_ALREADY_REVIEWED',
          message: 'Yêu cầu rút tiền này đã được xử lý trước đó',
        });
      }

      const wallet = await tx.wallet.findUnique({
        where: { id: w.walletId },
        select: { id: true, userId: true },
      });
      if (!wallet) {
        throw new NotFoundException({
          code: 'WALLET_NOT_FOUND',
          message: 'Không tìm thấy ví người dùng',
        });
      }

      if (dto.action === 'APPROVE') {
        await this.ledgerService.post(
          `WDR_${w.id}`,
          [
            {
              userId: wallet.userId,
              account: LedgerAccount.SELLER_WALLET,
              debit: w.amount,
              credit: 0,
              memo: `Chi trả rút tiền #${w.id}`,
            },
            {
              userId: wallet.userId,
              account: LedgerAccount.PAYOUT_EXTERNAL,
              debit: 0,
              credit: w.amount,
              memo: `Chuyển khoản ngân hàng cho lệnh rút #${w.id}`,
            },
          ],
          tx,
        );

        return tx.withdrawal.update({
          where: { id: w.id },
          data: {
            status: WithdrawalStatus.APPROVED,
            reviewedById: adminId,
            note: dto.note?.trim() || 'Đã chuyển khoản chi trả',
            reviewedAt: now,
          },
        });
      }

      // REJECT: hoàn lại available
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { available: { increment: w.amount } },
      });

      return tx.withdrawal.update({
        where: { id: w.id },
        data: {
          status: WithdrawalStatus.REJECTED,
          reviewedById: adminId,
          note: dto.note?.trim() || 'Từ chối yêu cầu rút tiền, đã hoàn lại số dư ví',
          reviewedAt: now,
        },
      });
    });
  }
}

