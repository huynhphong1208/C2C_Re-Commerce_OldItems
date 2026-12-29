import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VoucherScope, VoucherType } from '@prisma/client';
import {
  IVoucherService,
  VoucherQuoteInput,
  VoucherQuoteResult,
} from '../../contracts/voucher.contract';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateVoucherDto, UpdateVoucherDto } from './dto/voucher.dto';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

@Injectable()
export class VouchersService implements IVoucherService {
  constructor(private readonly prisma: PrismaService) {}

  async quote(input: VoucherQuoteInput): Promise<VoucherQuoteResult> {
    const normalizedCode = (input.code || '').trim().toUpperCase();
    if (!normalizedCode) {
      return {
        valid: false,
        discount: 0,
        reason: 'Vui lòng nhập mã giảm giá',
      };
    }

    const voucher = await this.prisma.voucher.findUnique({
      where: { code: normalizedCode },
    });

    if (!voucher || !voucher.isActive) {
      return {
        valid: false,
        discount: 0,
        reason: 'Mã giảm giá không tồn tại hoặc đã ngừng áp dụng',
      };
    }

    const now = new Date();
    if (voucher.startsAt > now) {
      return {
        valid: false,
        discount: 0,
        reason: 'Mã giảm giá chưa đến thời gian áp dụng',
      };
    }

    if (voucher.endsAt < now) {
      return {
        valid: false,
        discount: 0,
        reason: 'Mã giảm giá đã hết hạn',
      };
    }

    if (voucher.usedCount >= voucher.usageLimit) {
      return {
        valid: false,
        discount: 0,
        reason: 'Mã giảm giá đã hết lượt sử dụng',
      };
    }

    if (voucher.scope === VoucherScope.SHOP) {
      if (!input.sellerId || voucher.sellerId !== input.sellerId) {
        return {
          valid: false,
          discount: 0,
          reason: 'Mã giảm giá chỉ áp dụng cho sản phẩm của shop phát hành',
        };
      }
    }

    const subtotal = Math.max(0, Math.round(input.subtotal || 0));
    const shippingFee = Math.max(0, Math.round(input.shippingFee || 0));

    if (subtotal < voucher.minOrder) {
      return {
        valid: false,
        discount: 0,
        reason: `Đơn hàng tối thiểu ${formatVnd(voucher.minOrder)} để dùng mã này`,
      };
    }

    if (input.userId > 0) {
      const userUsed = await this.prisma.voucherUsage.count({
        where: {
          voucherId: voucher.id,
          userId: input.userId,
        },
      });
      if (userUsed >= voucher.perUserLimit) {
        return {
          valid: false,
          discount: 0,
          reason: 'Bạn đã dùng hết số lượt cho phép của mã này',
        };
      }
    }

    let discount = 0;
    if (voucher.type === VoucherType.PERCENT) {
      const raw = Math.floor((subtotal * voucher.value) / 100);
      discount = voucher.maxDiscount != null ? Math.min(raw, voucher.maxDiscount) : raw;
      discount = Math.min(discount, subtotal);
    } else if (voucher.type === VoucherType.FIXED) {
      discount = Math.min(voucher.value, subtotal);
    } else if (voucher.type === VoucherType.FREESHIP) {
      const cap =
        voucher.maxDiscount != null
          ? Math.min(voucher.value, voucher.maxDiscount)
          : voucher.value;
      discount = Math.min(cap, shippingFee);
    }

    discount = Math.max(0, Math.round(discount));

    return {
      valid: true,
      voucherId: voucher.id,
      discount,
    };
  }

  async consume(
    voucherId: number,
    userId: number,
    paymentId: number,
    discount: number,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const updatedRows = await tx.$executeRaw`
      UPDATE "Voucher"
      SET "usedCount" = "usedCount" + 1
      WHERE "id" = ${voucherId}
        AND "isActive" = true
        AND "usedCount" < "usageLimit"
    `;

    if (Number(updatedRows) !== 1) {
      throw new ConflictException({
        code: 'VOUCHER_EXHAUSTED',
        message: 'Mã giảm giá đã hết lượt sử dụng hoặc không còn hiệu lực',
      });
    }

    await tx.voucherUsage.create({
      data: {
        voucherId,
        userId,
        paymentId,
        discount: Math.max(0, Math.round(discount)),
      },
    });
  }

  async release(paymentId: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const usages = await tx.voucherUsage.findMany({
        where: { paymentId },
        select: { id: true, voucherId: true },
      });
      if (usages.length === 0) return;

      await tx.voucherUsage.deleteMany({
        where: { paymentId },
      });

      const counts = new Map<number, number>();
      for (const usage of usages) {
        counts.set(usage.voucherId, (counts.get(usage.voucherId) ?? 0) + 1);
      }

      for (const [voucherId, count] of counts.entries()) {
        await tx.$executeRaw`
          UPDATE "Voucher"
          SET "usedCount" = GREATEST("usedCount" - ${count}, 0)
          WHERE "id" = ${voucherId}
        `;
      }
    });
  }

  async listAvailable(userId?: number | null) {
    const now = new Date();
    const vouchers = await this.prisma.voucher.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        // ẩn voucher cá nhân đổi từ điểm xanh với khách vãng lai
        NOT: {
          code: { startsWith: 'XANH-' },
        },
      },
      orderBy: [{ scope: 'asc' }, { endsAt: 'asc' }],
    });

    const filtered = vouchers.filter((v) => v.usedCount < v.usageLimit);

    if (!userId) {
      return filtered.map((v) => ({
        ...v,
        remainingUses: v.usageLimit - v.usedCount,
        userRemainingUses: v.perUserLimit,
      }));
    }

    const usages = await this.prisma.voucherUsage.groupBy({
      by: ['voucherId'],
      where: {
        userId,
        voucherId: { in: filtered.map((v) => v.id) },
      },
      _count: { _all: true },
    });
    const usedMap = new Map(usages.map((u) => [u.voucherId, u._count._all]));

    return filtered
      .map((v) => {
        const userUsed = usedMap.get(v.id) ?? 0;
        return {
          ...v,
          remainingUses: v.usageLimit - v.usedCount,
          userRemainingUses: Math.max(0, v.perUserLimit - userUsed),
        };
      })
      .filter((v) => v.userRemainingUses > 0);
  }

  async findAll() {
    return this.prisma.voucher.findMany({
      include: {
        campaign: {
          select: { id: true, name: true, slug: true, type: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: CreateVoucherDto) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.voucher.findUnique({ where: { code } });
    if (exists) {
      throw new ConflictException({
        code: 'VOUCHER_CODE_EXISTS',
        message: 'Mã voucher đã tồn tại',
      });
    }

    if (new Date(dto.startsAt) >= new Date(dto.endsAt)) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc',
      });
    }

    if (dto.type === VoucherType.PERCENT && dto.value > 100) {
      throw new BadRequestException({
        code: 'INVALID_PERCENT_VALUE',
        message: 'Phần trăm giảm giá tối đa là 100%',
      });
    }

    return this.prisma.voucher.create({
      data: {
        code,
        name: dto.name.trim(),
        type: dto.type,
        scope: dto.scope ?? VoucherScope.PLATFORM,
        sellerId: dto.sellerId ?? null,
        value: dto.value,
        maxDiscount: dto.maxDiscount ?? null,
        minOrder: dto.minOrder ?? 0,
        usageLimit: dto.usageLimit,
        perUserLimit: dto.perUserLimit ?? 1,
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        isActive: dto.isActive ?? true,
        campaignId: dto.campaignId ?? null,
      },
    });
  }

  async update(id: number, dto: UpdateVoucherDto) {
    const existing = await this.prisma.voucher.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'VOUCHER_NOT_FOUND',
        message: 'Không tìm thấy voucher',
      });
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    if (startsAt >= endsAt) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc',
      });
    }

    return this.prisma.voucher.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.value !== undefined ? { value: dto.value } : {}),
        ...(dto.maxDiscount !== undefined ? { maxDiscount: dto.maxDiscount } : {}),
        ...(dto.minOrder !== undefined ? { minOrder: dto.minOrder } : {}),
        ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
        ...(dto.perUserLimit !== undefined ? { perUserLimit: dto.perUserLimit } : {}),
        ...(dto.startsAt !== undefined ? { startsAt } : {}),
        ...(dto.endsAt !== undefined ? { endsAt } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.campaignId !== undefined ? { campaignId: dto.campaignId } : {}),
      },
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.voucher.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'VOUCHER_NOT_FOUND',
        message: 'Không tìm thấy voucher',
      });
    }

    const usageCount = await this.prisma.voucherUsage.count({
      where: { voucherId: id },
    });
    if (usageCount > 0) {
      return this.prisma.voucher.update({
        where: { id },
        data: { isActive: false },
      });
    }

    await this.prisma.voucher.delete({ where: { id } });
    return { deleted: true, id };
  }
}

