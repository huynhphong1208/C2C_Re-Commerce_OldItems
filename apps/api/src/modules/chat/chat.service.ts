import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { filterOffPlatformContent } from './content-filter';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async getOrCreateConversation(buyerId: number, listingId: number) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, sellerId: true, title: true, price: true, slug: true },
    });
    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }
    if (listing.sellerId === buyerId) {
      throw new BadRequestException({
        code: 'CANNOT_CHAT_OWN_LISTING',
        message: 'Bạn không thể tự nhắn tin cho sản phẩm của chính mình',
      });
    }

    const existing = await this.prisma.conversation.findUnique({
      where: { listingId_buyerId: { listingId, buyerId } },
      include: {
        listing: {
          include: { images: { orderBy: { position: 'asc' }, take: 1 } },
        },
      },
    });
    if (existing) {
      return { data: existing };
    }

    const created = await this.prisma.conversation.create({
      data: {
        listingId,
        buyerId,
        sellerId: listing.sellerId,
      },
      include: {
        listing: {
          include: { images: { orderBy: { position: 'asc' }, take: 1 } },
        },
      },
    });

    return { data: created };
  }

  async listConversations(userId: number) {
    const conversations = await this.prisma.conversation.findMany({
      where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
      include: {
        listing: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            status: true,
            images: { orderBy: { position: 'asc' }, take: 1 },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    const otherIds = Array.from(
      new Set(
        conversations.map((c) => (c.buyerId === userId ? c.sellerId : c.buyerId)),
      ),
    );
    const users = otherIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: otherIds } },
          select: { id: true, username: true, fullName: true, avatarUrl: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const data = await Promise.all(
      conversations.map(async (c) => {
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: c.id,
            senderId: { not: userId },
            type: { not: 'SYSTEM' },
            readAt: null,
          },
        });
        const otherId = c.buyerId === userId ? c.sellerId : c.buyerId;
        return {
          ...c,
          otherUser: userMap.get(otherId) ?? null,
          lastMessage: c.messages[0] ?? null,
          unreadCount,
        };
      }),
    );

    return { data };
  }

  async getMessages(userId: number, conversationId: number, cursor?: number) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        listing: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            status: true,
            sellerId: true,
            images: { orderBy: { position: 'asc' }, take: 1 },
          },
        },
      },
    });
    if (!conv) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Không tìm thấy hội thoại',
      });
    }
    if (conv.buyerId !== userId && conv.sellerId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền truy cập hội thoại này',
      });
    }

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 80,
    });

    const offerIds = messages
      .map((m) => m.offerId)
      .filter((id): id is number => id !== null);
    const offers = offerIds.length
      ? await this.prisma.offer.findMany({ where: { id: { in: offerIds } } })
      : [];
    const offerMap = new Map(offers.map((o) => [o.id, o]));

    return {
      data: {
        conversation: conv,
        messages: messages.map((m) => ({
          ...m,
          offer: m.offerId ? offerMap.get(m.offerId) ?? null : null,
        })),
      },
    };
  }

  async sendMessage(userId: number, conversationId: number, rawContent: string) {
    const trimmed = rawContent.trim();
    if (!trimmed) {
      throw new BadRequestException({
        code: 'EMPTY_MESSAGE',
        message: 'Nội dung tin nhắn không được trống',
      });
    }

    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!conv) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Không tìm thấy hội thoại',
      });
    }
    if (conv.buyerId !== userId && conv.sellerId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền gửi tin trong hội thoại này',
      });
    }

    const { content, flagged } = filterOffPlatformContent(trimmed);
    const message = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: userId,
        type: 'TEXT',
        content,
        flagged,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    const otherId = conv.buyerId === userId ? conv.sellerId : conv.buyerId;
    this.gateway.emitToConv(conversationId, 'chat:new', message);
    this.gateway.emitToUser(otherId, 'chat:new', message);

    let systemWarning: typeof message | null = null;
    if (flagged) {
      systemWarning = await this.prisma.message.create({
        data: {
          conversationId,
          senderId: 0,
          type: 'SYSTEM',
          content:
            'Cảnh báo an toàn: ReLoop đã che thông tin liên hệ/tài khoản ngoài sàn. Giao dịch ngoài sàn không được bảo vệ bởi Escrow.',
          flagged: false,
        },
      });
      this.gateway.emitToConv(conversationId, 'chat:new', systemWarning);
      this.gateway.emitToUser(otherId, 'chat:new', systemWarning);
    }

    return { data: { message, systemWarning } };
  }

  async markRead(userId: number, conversationId: number) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!conv || (conv.buyerId !== userId && conv.sellerId !== userId)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Không có quyền' });
    }
    await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: userId },
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { data: { read: true } };
  }
}
