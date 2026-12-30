import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ListingStatus, OfferStatus } from '@prisma/client';
import { DOMAIN_EVENTS } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AddCartItemDto } from './dto/cart.dto';

export function isListingAvailableForCheckout(
  status: ListingStatus,
  reservedUntil: Date | null,
  now = new Date(),
): boolean {
  return (
    status === ListingStatus.ACTIVE ||
    (status === ListingStatus.RESERVED &&
      reservedUntil !== null &&
      reservedUntil < now)
  );
}

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getCart(userId: number) {
    const now = new Date();
    const cartItems = await this.prisma.cartItem.findMany({
      where: { userId },
      include: {
        listing: {
          include: {
            images: { orderBy: { position: 'asc' }, take: 1 },
            seller: {
              select: {
                id: true,
                username: true,
                fullName: true,
                avatarUrl: true,
                province: true,
                kycStatus: true,
                reputationScore: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const offerIds = cartItems
      .map((i) => i.offerId)
      .filter((id): id is number => typeof id === 'number');
    const offers =
      offerIds.length > 0
        ? await this.prisma.offer.findMany({
            where: { id: { in: offerIds }, buyerId: userId },
          })
        : [];
    const offerMap = new Map(offers.map((o) => [o.id, o]));

    const groupsMap = new Map<
      number,
      {
        seller: (typeof cartItems)[number]['listing']['seller'];
        items: Array<{
          id: number;
          listingId: number;
          slug: string;
          title: string;
          imageUrl: string | null;
          size: string | null;
          conditionGrade: string;
          province: string;
          weightG: number;
          originalListingPrice: number;
          effectivePrice: number;
          offerId: number | null;
          available: boolean;
          unavailableReason: string | null;
        }>;
        subtotal: number;
      }
    >();

    for (const ci of cartItems) {
      const l = ci.listing;
      const available = isListingAvailableForCheckout(l.status, l.reservedUntil, now);
      let unavailableReason: string | null = null;
      if (!available) {
        unavailableReason =
          l.status === ListingStatus.SOLD
            ? 'Sản phẩm đã bán'
            : l.status === ListingStatus.RESERVED
              ? 'Đang có người giữ hàng thanh toán'
              : 'Sản phẩm hiện không khả dụng';
      }

      let effectivePrice = l.price;
      let validOfferId: number | null = null;
      if (ci.offerId) {
        const offer = offerMap.get(ci.offerId);
        if (
          offer &&
          offer.listingId === l.id &&
          offer.status === OfferStatus.ACCEPTED &&
          (!offer.expiresAt || offer.expiresAt > now)
        ) {
          effectivePrice = offer.counterAmount ?? offer.amount;
          validOfferId = offer.id;
        }
      }

      if (!groupsMap.has(l.sellerId)) {
        groupsMap.set(l.sellerId, {
          seller: l.seller,
          items: [],
          subtotal: 0,
        });
      }

      const group = groupsMap.get(l.sellerId)!;
      group.items.push({
        id: ci.id,
        listingId: l.id,
        slug: l.slug,
        title: l.title,
        imageUrl: l.images[0]?.url ?? null,
        size: l.size,
        conditionGrade: l.conditionGrade,
        province: l.province,
        weightG: l.weightG,
        originalListingPrice: l.price,
        effectivePrice,
        offerId: validOfferId,
        available,
        unavailableReason,
      });

      if (available) {
        group.subtotal += effectivePrice;
      }
    }

    const groups = Array.from(groupsMap.values());
    const availableCount = groups.reduce(
      (sum, g) => sum + g.items.filter((i) => i.available).length,
      0,
    );
    const totalCount = cartItems.length;
    const subtotal = groups.reduce((sum, g) => sum + g.subtotal, 0);

    return {
      groups,
      totalCount,
      availableCount,
      subtotal,
    };
  }

  async addItem(userId: number, dto: AddCartItemDto) {
    const now = new Date();
    const listing = await this.prisma.listing.findUnique({
      where: { id: dto.listingId },
      select: {
        id: true,
        sellerId: true,
        status: true,
        reservedUntil: true,
      },
    });

    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    // BR-15: không được mua đồ của chính mình
    if (listing.sellerId === userId) {
      throw new BadRequestException({
        code: 'CANNOT_BUY_OWN_LISTING',
        message: 'Bạn không thể mua sản phẩm do chính mình đăng bán',
      });
    }

    if (!isListingAvailableForCheckout(listing.status, listing.reservedUntil, now)) {
      throw new ConflictException({
        code: 'LISTING_NOT_AVAILABLE',
        message: 'Sản phẩm đã có người mua hoặc đang được giữ hàng',
      });
    }

    let validOfferId: number | null = null;
    if (dto.offerId) {
      const offer = await this.prisma.offer.findUnique({
        where: { id: dto.offerId },
      });
      if (
        !offer ||
        offer.listingId !== listing.id ||
        offer.buyerId !== userId ||
        offer.status !== OfferStatus.ACCEPTED ||
        (offer.expiresAt && offer.expiresAt <= now)
      ) {
        throw new BadRequestException({
          code: 'INVALID_OFFER',
          message: 'Đề nghị trả giá không hợp lệ hoặc đã hết hạn',
        });
      }
      validOfferId = offer.id;
    }

    await this.prisma.cartItem.upsert({
      where: {
        userId_listingId: {
          userId,
          listingId: listing.id,
        },
      },
      update: { offerId: validOfferId },
      create: {
        userId,
        listingId: listing.id,
        offerId: validOfferId,
      },
    });

    await this.emitCartUpdated(userId);
    return this.getCart(userId);
  }

  async removeItem(userId: number, listingId: number) {
    await this.prisma.cartItem.deleteMany({
      where: { userId, listingId },
    });

    await this.emitCartUpdated(userId);
    return this.getCart(userId);
  }

  private async emitCartUpdated(userId: number) {
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      select: { listingId: true },
    });
    this.eventEmitter.emit(DOMAIN_EVENTS.CART_UPDATED, {
      userId,
      listingIds: items.map((i) => i.listingId),
    });
  }
}

