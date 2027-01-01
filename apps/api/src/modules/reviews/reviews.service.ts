import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DOMAIN_EVENTS } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(authorId: number, dto: CreateReviewDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    // BR-60: chỉ buyer hoặc seller của đơn
    const isBuyer = order.buyerId === authorId;
    const isSeller = order.sellerId === authorId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền đánh giá đơn hàng này',
      });
    }

    // BR-60: chỉ khi đơn COMPLETED hoặc RELEASED
    if (order.status !== 'COMPLETED' && order.status !== 'RELEASED') {
      throw new BadRequestException({
        code: 'ORDER_NOT_REVIEWABLE',
        message: 'Chỉ được đánh giá khi đơn hàng đã hoàn tất hoặc đã giải ngân',
      });
    }

    // BR-60: trong vòng 14 ngày
    const refDate = order.completedAt ?? order.releasedAt ?? order.updatedAt;
    if (Date.now() - refDate.getTime() > FOURTEEN_DAYS_MS) {
      throw new BadRequestException({
        code: 'REVIEW_WINDOW_EXPIRED',
        message: 'Đã quá thời hạn 14 ngày kể từ khi đơn hoàn tất để đánh giá',
      });
    }

    // BR-60: mỗi chiều 1 lần
    const existing = await this.prisma.review.findUnique({
      where: {
        orderId_authorId: { orderId: dto.orderId, authorId },
      },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ALREADY_REVIEWED',
        message: 'Bạn đã đánh giá đơn hàng này rồi',
      });
    }

    const direction = isBuyer ? 'BUYER_TO_SELLER' : 'SELLER_TO_BUYER';
    const targetId = isBuyer ? order.sellerId : order.buyerId;
    const images = dto.images ?? [];

    const created = await this.prisma.review.create({
      data: {
        orderId: dto.orderId,
        authorId,
        targetId,
        direction,
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        images: images.length > 0 ? images : undefined,
      },
      include: {
        author: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
      },
    });

    // Cập nhật điểm uy tín BR-61
    await this.recalculateReputation(targetId);

    this.eventEmitter.emit(DOMAIN_EVENTS.REVIEW_CREATED, {
      reviewId: created.id,
      authorId,
      hasPhoto: images.length > 0,
    });

    return { data: created };
  }

  async recalculateReputation(userId: number): Promise<number> {
    const [reviewAgg, sellerOrders, lostDisputes] = await Promise.all([
      this.prisma.review.aggregate({
        where: { targetId: userId },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      this.prisma.order.findMany({
        where: {
          sellerId: userId,
          status: { in: ['COMPLETED', 'RELEASED', 'CANCELLED_REFUNDED', 'REFUNDED', 'PARTIAL_REFUND'] },
        },
        select: {
          status: true,
          shipDeadline: true,
          shipment: { select: { shippedAt: true } },
        },
      }),
      this.prisma.dispute.count({
        where: {
          order: { sellerId: userId },
          status: { in: ['RESOLVED_REFUND', 'RESOLVED_PARTIAL'] },
        },
      }),
    ]);

    const avgRating = reviewAgg._avg.rating ?? 5;
    const totalOrders = sellerOrders.length;

    let onTimeRate = 1;
    if (totalOrders > 0) {
      const shippedOnTime = sellerOrders.filter((o) => {
        if (o.status === 'CANCELLED_REFUNDED') return false;
        if (!o.shipDeadline || !o.shipment?.shippedAt) return true;
        return o.shipment.shippedAt <= o.shipDeadline;
      }).length;
      onTimeRate = shippedOnTime / totalOrders;
    }

    const disputeLostRate =
      totalOrders > 0 ? Math.min(1, lostDisputes / totalOrders) : 0;

    // BR-61: score = 0.6*avgRating + 0.2*(5*onTimeRate) + 0.2*(5*(1 - disputeLostRate))
    const score =
      0.6 * avgRating +
      0.2 * (5 * onTimeRate) +
      0.2 * (5 * (1 - disputeLostRate));

    const rounded = Math.round(Math.max(1, Math.min(5, score)) * 100) / 100;

    await this.prisma.user.update({
      where: { id: userId },
      data: { reputationScore: rounded },
    });

    return rounded;
  }

  async listByUser(targetId: number) {
    const [reviews, agg] = await Promise.all([
      this.prisma.review.findMany({
        where: { targetId },
        include: {
          author: {
            select: { id: true, username: true, fullName: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.review.aggregate({
        where: { targetId },
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);

    return {
      data: reviews,
      meta: {
        total: agg._count._all,
        avgRating: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : 5,
      },
    };
  }
}
