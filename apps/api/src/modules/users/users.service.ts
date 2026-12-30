import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getProvinceByName, normalizeProvinceName } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAddressDto } from './dto/address.dto';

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
}

