import { Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DOMAIN_EVENTS,
  type DisputeOpenedPayload,
  type DisputeResolvedPayload,
  type ListingModeratedPayload,
  type OrderCancelledRefundedPayload,
  type OrderPaidPayload,
  type OrderReleasedPayload,
  type OrderStepPayload,
} from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';

interface NotifyInput {
  userId: number;
  type: string;
  title: string;
  body: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async createAndEmit(input: NotifyInput) {
    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        link: input.link ?? null,
      },
    });
    this.gateway.emitToUser(input.userId, 'notify:new', created);
    return created;
  }

  async listForUser(userId: number, limit = 30) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: Math.min(100, Math.max(1, limit)),
      }),
      this.prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ]);

    return {
      data: items,
      meta: { unreadCount },
    };
  }

  async markAllRead(userId: number) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { data: { updated: true } };
  }

  async markRead(userId: number, id: number) {
    const item = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Không tìm thấy thông báo',
      });
    }
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: item.readAt ?? new Date() },
    });
    return { data: updated };
  }

  // ===== Domain Event Listeners (TV1 & TV2) =====

  @OnEvent(DOMAIN_EVENTS.ORDER_PAID)
  async onOrderPaid(payload: OrderPaidPayload) {
    await this.createAndEmit({
      userId: payload.buyerId,
      type: 'ORDER_PAID',
      title: 'Thanh toán thành công',
      body: 'Tiền của bạn đang được ReLoop Escrow giữ hộ an toàn.',
      link: '/tai-khoan/don-mua',
    });

    for (const sellerId of payload.sellerIds ?? []) {
      await this.createAndEmit({
        userId: sellerId,
        type: 'ORDER_PAID',
        title: 'Bạn có đơn hàng mới',
        body: 'Người mua đã thanh toán vào Escrow. Vui lòng gửi hàng trong 48 giờ.',
        link: '/kenh-nguoi-ban/don-ban',
      });
    }
  }

  @OnEvent(DOMAIN_EVENTS.ORDER_SHIPPED)
  async onOrderShipped(payload: OrderStepPayload) {
    await this.createAndEmit({
      userId: payload.buyerId,
      type: 'ORDER_SHIPPED',
      title: 'Đơn hàng đang được giao',
      body: 'Người bán đã bàn giao kiện hàng cho đơn vị vận chuyển.',
      link: '/tai-khoan/don-mua',
    });
  }

  @OnEvent(DOMAIN_EVENTS.ORDER_DELIVERED)
  async onOrderDelivered(payload: OrderStepPayload) {
    await this.createAndEmit({
      userId: payload.buyerId,
      type: 'ORDER_DELIVERED',
      title: 'Đơn hàng đã giao – Kiểm hàng 72h',
      body: 'Vui lòng kiểm tra sản phẩm và xác nhận hài lòng (hoặc khiếu nại) trong 72 giờ.',
      link: '/tai-khoan/don-mua',
    });
  }

  @OnEvent(DOMAIN_EVENTS.ORDER_RELEASED)
  async onOrderReleased(payload: OrderReleasedPayload) {
    await this.createAndEmit({
      userId: payload.sellerId,
      type: 'ORDER_RELEASED',
      title: 'Đã giải ngân vào ví',
      body: `Đơn hàng hoàn tất. Số tiền thực nhận ${payload.netAmount.toLocaleString('vi-VN')}₫ đã chuyển vào ví chờ.`,
      link: '/tai-khoan/vi',
    });
  }

  @OnEvent(DOMAIN_EVENTS.ORDER_CANCELLED)
  async onOrderCancelled(payload: OrderCancelledRefundedPayload) {
    await this.createAndEmit({
      userId: payload.buyerId,
      type: 'ORDER_CANCELLED',
      title: 'Đơn hàng đã bị hủy',
      body: payload.reason || 'Đơn hàng đã được hủy theo quy định.',
      link: '/tai-khoan/don-mua',
    });
    if (payload.sellerId) {
      await this.createAndEmit({
        userId: payload.sellerId,
        type: 'ORDER_CANCELLED',
        title: 'Đơn hàng đã bị hủy',
        body: payload.reason || 'Đơn hàng của bạn đã bị hủy.',
        link: '/kenh-nguoi-ban/don-ban',
      });
    }
  }

  @OnEvent(DOMAIN_EVENTS.DISPUTE_OPENED)
  async onDisputeOpened(payload: DisputeOpenedPayload) {
    await this.createAndEmit({
      userId: payload.sellerId,
      type: 'DISPUTE_OPENED',
      title: 'Đơn hàng có khiếu nại mới',
      body: 'Người mua đã mở khiếu nại. Vui lòng phản hồi trong vòng 48 giờ.',
      link: '/kenh-nguoi-ban/don-ban',
    });
  }

  @OnEvent(DOMAIN_EVENTS.DISPUTE_RESOLVED)
  async onDisputeResolved(payload: DisputeResolvedPayload) {
    const body = `Admin đã phân xử khiếu nại (${payload.result}).`;
    await this.createAndEmit({
      userId: payload.buyerId,
      type: 'DISPUTE_RESOLVED',
      title: 'Kết quả phân xử khiếu nại',
      body,
      link: '/tai-khoan/don-mua',
    });
    await this.createAndEmit({
      userId: payload.sellerId,
      type: 'DISPUTE_RESOLVED',
      title: 'Kết quả phân xử khiếu nại',
      body,
      link: '/kenh-nguoi-ban/don-ban',
    });
  }

  @OnEvent(DOMAIN_EVENTS.LISTING_APPROVED)
  async onListingApproved(payload: ListingModeratedPayload) {
    await this.createAndEmit({
      userId: payload.sellerId,
      type: 'LISTING_APPROVED',
      title: 'Tin đăng đã được duyệt',
      body: 'Sản phẩm của bạn đã hiển thị công khai trên ReLoop.',
      link: '/kenh-nguoi-ban/tin-dang',
    });
  }

  @OnEvent(DOMAIN_EVENTS.LISTING_REJECTED)
  async onListingRejected(payload: ListingModeratedPayload) {
    await this.createAndEmit({
      userId: payload.sellerId,
      type: 'LISTING_REJECTED',
      title: 'Tin đăng chưa được duyệt',
      body: payload.reason
        ? `Lý do: ${payload.reason}`
        : 'Vui lòng kiểm tra và chỉnh sửa lại nội dung tin đăng.',
      link: '/kenh-nguoi-ban/tin-dang',
    });
  }
}
