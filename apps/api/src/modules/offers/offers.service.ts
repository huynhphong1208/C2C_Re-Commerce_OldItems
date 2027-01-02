import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BR } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async createOffer(buyerId: number, listingId: number, amount: number) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
    });
    if (!listing || listing.status !== 'ACTIVE') {
      throw new BadRequestException({
        code: 'LISTING_NOT_AVAILABLE',
        message: 'Sản phẩm không còn khả dụng để trả giá',
      });
    }

    if (listing.sellerId === buyerId) {
      throw new ForbiddenException({
        code: 'CANNOT_OFFER_OWN_LISTING',
        message: 'Bạn không thể tự trả giá sản phẩm của chính mình',
      });
    }

    // BR-20: >= 50% giá niêm yết
    const minAmount = Math.ceil(listing.price * BR.OFFER.MIN_RATIO);
    if (amount < minAmount || amount >= listing.price) {
      throw new BadRequestException({
        code: 'INVALID_OFFER_AMOUNT',
        message: `Giá đề nghị phải từ ${minAmount.toLocaleString('vi-VN')}₫ (50%) và thấp hơn giá niêm yết`,
      });
    }

    // BR-20: <= 3 lần / 24h / listing / buyer
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentCount = await this.prisma.offer.count({
      where: { listingId, buyerId, createdAt: { gte: since } },
    });
    if (recentCount >= BR.OFFER.MAX_PER_24H) {
      throw new BadRequestException({
        code: 'OFFER_LIMIT_REACHED',
        message: `Bạn chỉ được trả giá tối đa ${BR.OFFER.MAX_PER_24H} lần cho mỗi sản phẩm trong 24 giờ`,
      });
    }

    // Tìm hoặc tạo hội thoại
    let conv = await this.prisma.conversation.findUnique({
      where: { listingId_buyerId: { listingId, buyerId } },
    });
    if (!conv) {
      conv = await this.prisma.conversation.create({
        data: { listingId, buyerId, sellerId: listing.sellerId },
      });
    }

    const offer = await this.prisma.offer.create({
      data: {
        listingId,
        buyerId,
        amount,
        status: 'PENDING',
      },
    });

    const msg = await this.prisma.message.create({
      data: {
        conversationId: conv.id,
        senderId: buyerId,
        type: 'OFFER',
        content: `Đề nghị mua với giá ${amount.toLocaleString('vi-VN')}₫`,
        offerId: offer.id,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: new Date() },
    });

    this.gateway.emitToConv(conv.id, 'chat:new', { ...msg, offer });
    this.gateway.emitToUser(listing.sellerId, 'offer:update', offer);
    this.gateway.emitToUser(buyerId, 'offer:update', offer);

    return { data: { offer, conversationId: conv.id, message: msg } };
  }

  async respondOffer(
    userId: number,
    offerId: number,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    counterAmount?: number,
  ) {
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: { listing: true },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: 'Không tìm thấy đề nghị trả giá',
      });
    }

    const isSeller = offer.listing.sellerId === userId;
    const isBuyer = offer.buyerId === userId;

    if (!isSeller && !isBuyer) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xử lý đề nghị này',
      });
    }

    // Seller xử lý PENDING; Buyer được ACCEPT/REJECT khi COUNTERED
    if (isBuyer && (offer.status !== 'COUNTERED' || action === 'COUNTER')) {
      throw new ForbiddenException({
        code: 'INVALID_OFFER_ACTION',
        message: 'Người mua chỉ được chấp nhận hoặc từ chối giá trả ngược',
      });
    }
    if (isSeller && offer.status !== 'PENDING') {
      throw new BadRequestException({
        code: 'OFFER_ALREADY_HANDLED',
        message: 'Đề nghị này đã được xử lý trước đó',
      });
    }

    let nextStatus = offer.status;
    let expiresAt: Date | null = null;
    let nextCounter = offer.counterAmount;
    let nextAmount = offer.amount;

    if (action === 'ACCEPT') {
      nextStatus = 'ACCEPTED';
      expiresAt = new Date(
        Date.now() + BR.OFFER.ACCEPT_VALID_HOURS * 60 * 60 * 1000,
      );
      if (offer.status === 'COUNTERED' && offer.counterAmount) {
        nextAmount = offer.counterAmount;
      }
    } else if (action === 'REJECT') {
      nextStatus = 'REJECTED';
    } else if (action === 'COUNTER') {
      if (
        !counterAmount ||
        counterAmount < Math.ceil(offer.listing.price * BR.OFFER.MIN_RATIO) ||
        counterAmount >= offer.listing.price
      ) {
        throw new BadRequestException({
          code: 'INVALID_COUNTER_AMOUNT',
          message: 'Giá trả ngược không hợp lệ',
        });
      }
      nextStatus = 'COUNTERED';
      nextCounter = counterAmount;
    }

    const updated = await this.prisma.offer.update({
      where: { id: offerId },
      data: {
        status: nextStatus,
        amount: nextAmount,
        counterAmount: nextCounter,
        expiresAt,
      },
    });

    const conv = await this.prisma.conversation.findUnique({
      where: {
        listingId_buyerId: {
          listingId: offer.listingId,
          buyerId: offer.buyerId,
        },
      },
    });

    if (conv) {
      this.gateway.emitToConv(conv.id, 'offer:update', updated);
    }
    this.gateway.emitToUser(offer.buyerId, 'offer:update', updated);
    this.gateway.emitToUser(offer.listing.sellerId, 'offer:update', updated);

    return { data: updated };
  }

  async expireOldOffers() {
    const res = await this.prisma.offer.updateMany({
      where: {
        status: 'ACCEPTED',
        expiresAt: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    });
    return res.count;
  }
}
