import { BadRequestException, Injectable } from '@nestjs/common';
import { VoucherScope, VoucherType } from '@prisma/client';
import { BR } from '@reloop/shared';
import * as crypto from 'crypto';
import { IGreenPointService } from '../../contracts/green-points.contract';
import { PrismaService } from '../../prisma/prisma.service';

const REDEEM_COST = 500;
const REDEEM_VALID_DAYS = 30;

@Injectable()
export class GreenPointsService implements IGreenPointService {
  constructor(private readonly prisma: PrismaService) {}

  async award(
    userId: number,
    type: string,
    points: number,
    refType?: string,
    refId?: string,
  ): Promise<void> {
    if (!points || !Number.isInteger(points)) return;

    await this.prisma.$transaction(async (tx) => {
      await tx.greenPointTxn.create({
        data: {
          userId,
          type,
          points,
          refType: refType ?? null,
          refId: refId ?? null,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          greenPoints: { increment: points },
        },
      });
    });
  }

  async getMySummary(userId: number) {
    const [user, history, boughtItems] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { greenPoints: true, referralCode: true },
      }),
      this.prisma.greenPointTxn.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.orderItem.findMany({
        where: {
          order: {
            buyerId: userId,
            status: { in: ['COMPLETED', 'RELEASED'] },
          },
        },
        select: {
          listing: { select: { co2SavedKg: true } },
        },
      }),
    ]);

    const co2SavedKg = Number(
      boughtItems
        .reduce((sum, item) => sum + (item.listing?.co2SavedKg ?? 0), 0)
        .toFixed(2),
    );

    return {
      points: user?.greenPoints ?? 0,
      referralCode: user?.referralCode ?? null,
      co2SavedKg,
      redeemCost: REDEEM_COST,
      redeemValueVnd: BR.GREEN_POINTS.REDEEM_500_TO_VND,
      history,
    };
  }

  async redeem(userId: number) {
    const now = new Date();
    const endsAt = new Date(
      now.getTime() + REDEEM_VALID_DAYS * 24 * 60 * 60 * 1000,
    );
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const code = `XANH-${suffix}`;

    return this.prisma.$transaction(async (tx) => {
      const updatedRows = await tx.$executeRaw`
        UPDATE "User"
        SET "greenPoints" = "greenPoints" - ${REDEEM_COST}
        WHERE "id" = ${userId}
          AND "greenPoints" >= ${REDEEM_COST}
      `;

      if (Number(updatedRows) !== 1) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_GREEN_POINTS',
          message: `Bạn cần tối thiểu ${REDEEM_COST} Điểm Xanh để đổi voucher`,
        });
      }

      const voucher = await tx.voucher.create({
        data: {
          code,
          name: `Voucher Đổi Điểm Xanh (${BR.GREEN_POINTS.REDEEM_500_TO_VND.toLocaleString('vi-VN')}đ)`,
          type: VoucherType.FIXED,
          scope: VoucherScope.PLATFORM,
          value: BR.GREEN_POINTS.REDEEM_500_TO_VND,
          minOrder: 50000,
          usageLimit: 1,
          perUserLimit: 1,
          startsAt: now,
          endsAt,
          isActive: true,
        },
      });

      await tx.greenPointTxn.create({
        data: {
          userId,
          type: 'REDEEM',
          points: -REDEEM_COST,
          refType: 'Voucher',
          refId: String(voucher.id),
        },
      });

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { greenPoints: true },
      });

      return {
        voucher,
        remainingPoints: user?.greenPoints ?? 0,
      };
    });
  }
}

