import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DisputeStatus, KycStatus, Prisma } from '@prisma/client';
import { getProvinceByName, normalizeProvinceName } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAddressDto } from './dto/address.dto';
import {
  ListAdminUsersQueryDto,
  LockUserDto,
  ReviewKycDto,
  SubmitKycDto,
  UpdateProfileDto,
} from './dto/users-admin.dto';

function maskIdNumber(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (cleaned.length <= 4) return '****';
  return `${cleaned.slice(0, 3)}****${cleaned.slice(-3)}`;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listAddresses(userId: number) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { id: 'desc' }],
    });
  }

  async createAddress(userId: number, dto: CreateAddressDto) {
    const normalizedProvince = normalizeProvinceName(dto.province);
    if (!normalizedProvince) {
      throw new BadRequestException({
        code: 'INVALID_PROVINCE',
        message: 'Tỉnh/thành phố không hợp lệ',
      });
    }

    const provinceInfo = getProvinceByName(normalizedProvince);
    const lat =
      typeof dto.lat === 'number' && Number.isFinite(dto.lat)
        ? dto.lat
        : (provinceInfo?.lat ?? 10.7769);
    const lng =
      typeof dto.lng === 'number' && Number.isFinite(dto.lng)
        ? dto.lng
        : (provinceInfo?.lng ?? 106.7009);

    return this.prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId } });
      const makeDefault = dto.isDefault === true || existingCount === 0;

      if (makeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          receiverName: dto.receiverName.trim(),
          phone: dto.phone.trim(),
          province: normalizedProvince,
          district: dto.district?.trim() || null,
          ward: dto.ward?.trim() || null,
          street: dto.street.trim(),
          lat,
          lng,
          isDefault: makeDefault,
        },
      });
    });
  }

  async deleteAddress(userId: number, addressId: number) {
    const address = await this.prisma.address.findUnique({
      where: { id: addressId },
    });

    if (!address) {
      throw new NotFoundException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'Không tìm thấy địa chỉ',
      });
    }

    if (address.userId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xóa địa chỉ này',
      });
    }

    await this.prisma.address.delete({ where: { id: addressId } });
    return { deleted: true, id: addressId };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const data: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.bio !== undefined) data.bio = dto.bio.trim() || null;
    if (dto.province !== undefined) {
      if (!dto.province.trim()) {
        data.province = null;
      } else {
        const normalized = normalizeProvinceName(dto.province);
        if (!normalized) {
          throw new BadRequestException({
            code: 'INVALID_PROVINCE',
            message: 'Tỉnh/thành phố không hợp lệ',
          });
        }
        const info = getProvinceByName(normalized);
        data.province = normalized;
        if (info) {
          data.lat = info.lat;
          data.lng = info.lng;
        }
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        fullName: true,
        username: true,
        phone: true,
        phoneVerified: true,
        kycStatus: true,
        bio: true,
        province: true,
        reputationScore: true,
      },
    });
  }

  async submitKyc(userId: number, dto: SubmitKycDto, ip?: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, kycStatus: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy tài khoản',
      });
    }
    if (user.kycStatus === KycStatus.VERIFIED) {
      throw new ConflictException({
        code: 'KYC_ALREADY_VERIFIED',
        message: 'Tài khoản của bạn đã được xác thực eKYC',
      });
    }

    const kycPayload = {
      idNumberMasked: maskIdNumber(dto.idNumber),
      fullNameOnId: dto.fullNameOnId.trim(),
      frontImageUrl: dto.frontImageUrl.trim(),
      backImageUrl: dto.backImageUrl?.trim() || null,
      submittedAt: new Date().toISOString(),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: userId },
        data: { kycStatus: KycStatus.PENDING },
        select: { id: true, kycStatus: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'SUBMIT_KYC',
          entity: 'User',
          entityId: String(userId),
          before: { kycStatus: user.kycStatus },
          after: kycPayload,
          ip: ip ?? null,
        },
      });

      return next;
    });

    return { ...updated, submission: kycPayload };
  }

  async listAdminUsers(query: ListAdminUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      ...(query.kycStatus ? { kycStatus: query.kycStatus } : {}),
      ...(typeof query.riskFlag === 'boolean'
        ? { riskFlag: query.riskFlag }
        : {}),
      ...(typeof query.isLocked === 'boolean'
        ? { isLocked: query.isLocked }
        : {}),
      ...(query.q && query.q.trim()
        ? {
            OR: [
              { email: { contains: query.q.trim(), mode: 'insensitive' } },
              { fullName: { contains: query.q.trim(), mode: 'insensitive' } },
              { username: { contains: query.q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ riskFlag: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          fullName: true,
          username: true,
          phone: true,
          phoneVerified: true,
          kycStatus: true,
          role: true,
          province: true,
          reputationScore: true,
          riskFlag: true,
          isLocked: true,
          lockedUntil: true,
          createdAt: true,
          wallet: { select: { available: true, pending: true } },
          _count: { select: { sellerOrders: true, buyerOrders: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const userIds = users.map((u) => u.id);
    const [kycLogs, lostDisputes] =
      userIds.length > 0
        ? await Promise.all([
            this.prisma.auditLog.findMany({
              where: {
                action: 'SUBMIT_KYC',
                entity: 'User',
                entityId: { in: userIds.map(String) },
              },
              orderBy: { createdAt: 'desc' },
            }),
            this.prisma.dispute.groupBy({
              by: ['orderId'],
              where: {
                order: { sellerId: { in: userIds } },
                status: {
                  in: [
                    DisputeStatus.RESOLVED_REFUND,
                    DisputeStatus.RESOLVED_PARTIAL,
                  ],
                },
              },
            }),
          ])
        : [[], []];

    const latestKycMap = new Map<string, unknown>();
    for (const log of kycLogs) {
      if (log.entityId && !latestKycMap.has(log.entityId)) {
        latestKycMap.set(log.entityId, log.after);
      }
    }

    const lostOrderIds = lostDisputes.map((d) => d.orderId);
    const lostOrders =
      lostOrderIds.length > 0
        ? await this.prisma.order.findMany({
            where: { id: { in: lostOrderIds } },
            select: { sellerId: true },
          })
        : [];
    const lostBySeller = new Map<number, number>();
    for (const o of lostOrders) {
      lostBySeller.set(o.sellerId, (lostBySeller.get(o.sellerId) ?? 0) + 1);
    }

    return {
      items: users.map((u) => ({
        ...u,
        disputesLost: lostBySeller.get(u.id) ?? 0,
        latestKycSubmission: latestKycMap.get(String(u.id)) ?? null,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async reviewKyc(userId: number, dto: ReviewKycDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, kycStatus: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy người dùng',
      });
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { kycStatus: dto.status as KycStatus },
      select: { id: true, email: true, fullName: true, kycStatus: true },
    });
  }

  async toggleLockUser(userId: number, adminId: number, dto: LockUserDto) {
    if (userId === adminId && dto.isLocked) {
      throw new BadRequestException({
        code: 'CANNOT_LOCK_SELF',
        message: 'Bạn không thể tự khóa tài khoản quản trị của chính mình',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isLocked: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy người dùng',
      });
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        isLocked: dto.isLocked,
        lockedUntil: dto.isLocked ? null : null,
        ...(dto.isLocked ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        isLocked: true,
      },
    });
  }
}

