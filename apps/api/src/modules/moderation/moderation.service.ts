import { Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DOMAIN_EVENTS } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listQueue(status = 'PENDING_REVIEW', page = 1, pageSize = 20) {
    const skip = (page - 1) * pageSize;
    const where: Record<string, unknown> = status === 'ALL' ? {} : { status };

    const [items, total, counts] = await Promise.all([
      this.prisma.listing.findMany({
        where: where as any,
        include: {
          images: { orderBy: { position: 'asc' } },
          category: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true } },
          seller: {
            select: {
              id: true,
              username: true,
              fullName: true,
              kycStatus: true,
              reputationScore: true,
              avatarUrl: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        skip,
        take: pageSize,
      }),
      this.prisma.listing.count({ where: where as any }),
      this.prisma.listing.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const c of counts) {
      statusCounts[c.status] = c._count._all;
    }

    return {
      data: items,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        statusCounts,
      },
    };
  }

  async approve(id: number) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy tin đăng',
      });
    }

    const updated = await this.prisma.listing.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        approvedAt: new Date(),
        rejectReason: null,
      },
      include: { images: { orderBy: { position: 'asc' } }, category: true, brand: true },
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.LISTING_APPROVED, {
      listingId: updated.id,
      sellerId: updated.sellerId,
    });

    return { data: updated };
  }

  async reject(id: number, reason: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy tin đăng',
      });
    }

    const updated = await this.prisma.listing.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectReason: reason.trim(),
      },
      include: { images: { orderBy: { position: 'asc' } }, category: true, brand: true },
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.LISTING_REJECTED, {
      listingId: updated.id,
      sellerId: updated.sellerId,
      reason: reason.trim(),
    });

    return { data: updated };
  }
}
