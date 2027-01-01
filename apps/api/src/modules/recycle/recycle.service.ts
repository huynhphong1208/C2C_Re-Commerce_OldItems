import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BR } from '@reloop/shared';
import {
  GREEN_POINT_SERVICE,
  IGreenPointService,
} from '../../contracts/green-points.contract';
import { PrismaService } from '../../prisma/prisma.service';
import { CheckinRecycleDto } from './dto/checkin-recycle.dto';

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Injectable()
export class RecycleService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(GREEN_POINT_SERVICE)
    private readonly greenPointService: IGreenPointService,
  ) {}

  async listPoints(lat?: number, lng?: number) {
    const points = await this.prisma.recyclePoint.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });

    const hasCoords =
      lat !== undefined &&
      lng !== undefined &&
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    const data = points.map((p) => {
      const distanceKm = hasCoords
        ? Math.round((haversineMeters(lat!, lng!, p.lat, p.lng) / 1000) * 10) / 10
        : null;
      return {
        id: p.id,
        name: p.name,
        address: p.address,
        province: p.province,
        lat: p.lat,
        lng: p.lng,
        openHours: p.openHours,
        acceptedItems: p.acceptedItems,
        distanceKm,
      };
    });

    if (hasCoords) {
      data.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return { data };
  }

  async checkin(userId: number, pointId: number, dto: CheckinRecycleDto) {
    const point = await this.prisma.recyclePoint.findUnique({
      where: { id: pointId },
    });
    if (!point || !point.isActive) {
      throw new NotFoundException({
        code: 'RECYCLE_POINT_NOT_FOUND',
        message: 'Không tìm thấy điểm thu gom tái chế',
      });
    }

    if (dto.qrSecret.trim() !== point.qrSecret) {
      throw new BadRequestException({
        code: 'INVALID_QR_SECRET',
        message: 'Mã QR check-in không khớp với điểm thu gom này',
      });
    }

    // BR-72: kiểm tra vị trí GPS <= 200m
    const distanceM = haversineMeters(dto.lat, dto.lng, point.lat, point.lng);
    if (distanceM > 200) {
      throw new BadRequestException({
        code: 'TOO_FAR_FROM_POINT',
        message: `Bạn đang cách điểm thu gom ${Math.round(distanceM)}m (yêu cầu ≤ 200m)`,
      });
    }

    // 1 lần / ngày / điểm
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const existing = await this.prisma.greenPointTxn.findFirst({
      where: {
        userId,
        type: 'RECYCLE_CHECKIN',
        refType: 'RecyclePoint',
        refId: String(pointId),
        createdAt: { gte: startOfDay },
      },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ALREADY_CHECKED_IN_TODAY',
        message: 'Bạn đã check-in điểm tái chế này hôm nay rồi',
      });
    }

    const awardedPoints = BR.GREEN_POINTS.RECYCLE_CHECKIN;
    await this.greenPointService.award(
      userId,
      'RECYCLE_CHECKIN',
      awardedPoints,
      'RecyclePoint',
      String(pointId),
    );

    return {
      data: {
        checkedIn: true,
        pointId,
        pointName: point.name,
        distanceMeters: Math.round(distanceM),
        pointsAwarded: awardedPoints,
      },
    };
  }
}
