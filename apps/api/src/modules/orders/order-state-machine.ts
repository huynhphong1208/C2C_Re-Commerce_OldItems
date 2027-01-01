import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: [OrderStatus.PAID_HELD, OrderStatus.CANCELLED],
  PAID_HELD: [OrderStatus.SHIPPED, OrderStatus.CANCELLED_REFUNDED],
  SHIPPED: [OrderStatus.DELIVERED],
  DELIVERED: [OrderStatus.COMPLETED, OrderStatus.DISPUTED],
  DISPUTED: [
    OrderStatus.REFUNDED,
    OrderStatus.PARTIAL_REFUND,
    OrderStatus.COMPLETED,
  ],
  COMPLETED: [OrderStatus.RELEASED],
  RELEASED: [],
  CANCELLED: [],
  CANCELLED_REFUNDED: [],
  REFUNDED: [],
  PARTIAL_REFUND: [],
};

export function scaleHoursToMs(hours: number): number {
  const rawScale = Number(process.env.TIME_SCALE);
  const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
  return Math.round((hours * 60 * 60 * 1000) / scale);
}

@Injectable()
export class OrderStateMachine {
  async transition(
    orderId: number,
    toStatus: OrderStatus,
    actorId: number | null,
    note: string | null,
    tx: Prisma.TransactionClient,
    extraData?: Prisma.OrderUpdateInput,
  ) {
    const locked = await tx.$queryRaw<
      Array<{ id: number; code: string; status: OrderStatus }>
    >`
      SELECT id, code, status
      FROM "Order"
      WHERE id = ${orderId}
      FOR UPDATE
    `;

    if (locked.length === 0) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    const current = locked[0];
    const allowed = ALLOWED_ORDER_TRANSITIONS[current.status] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Không thể chuyển trạng thái đơn ${current.code} từ ${current.status} sang ${toStatus}`,
      });
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        ...extraData,
        status: toStatus,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: current.status,
        toStatus,
        actorId,
        note: note ?? null,
      },
    });

    return updated;
  }
}

