import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  DisputeReason,
  DisputeStatus,
  OrderStatus,
  Prisma,
} from '@prisma/client';
import { BR, DOMAIN_EVENTS } from '@reloop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EscrowService } from '../escrow/escrow.service';
import {
  OrderStateMachine,
  scaleHoursToMs,
} from '../orders/order-state-machine';
import {
  CreateDisputeDto,
  ListAdminDisputesQueryDto,
  ResolveDisputeDto,
  RespondDisputeDto,
} from './dto/disputes.dto';

const PENDING_SETTLE_MARKER = '[PENDING_24H]';
const PENALTY_REASONS = new Set<DisputeReason>([
  DisputeReason.NOT_AS_DESCRIBED,
  DisputeReason.COUNTERFEIT,
]);

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stateMachine: OrderStateMachine,
    private readonly escrowService: EscrowService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async applySellerDisputePenalty(
    sellerId: number,
    reason: DisputeReason,
    tx: Prisma.TransactionClient,
  ) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const lostCount = await tx.dispute.count({
      where: {
        order: { sellerId },
        status: {
          in: [DisputeStatus.RESOLVED_REFUND, DisputeStatus.RESOLVED_PARTIAL],
        },
        resolvedAt: { gte: thirtyDaysAgo },
      },
    });

    const seller = await tx.user.findUnique({
      where: { id: sellerId },
      select: { reputationScore: true, riskFlag: true },
    });
    if (!seller) return;

    const data: Prisma.UserUpdateInput = {};
    if (PENALTY_REASONS.has(reason)) {
      data.reputationScore = Math.max(
        0,
        Math.round((seller.reputationScore - 0.5) * 100) / 100,
      );
    }
    if (lostCount >= BR.RISK_DISPUTE_LOST_30D && !seller.riskFlag) {
      data.riskFlag = true;
    }

    if (Object.keys(data).length > 0) {
      await tx.user.update({ where: { id: sellerId }, data });
    }
  }

  async openDispute(buyerId: number, dto: CreateDisputeDto) {
    const order = await this.prisma.order.findUnique({
      where: { code: dto.orderCode.trim() },
      include: { dispute: true },
    });

    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người mua của đơn hàng mới được mở khiếu nại',
      });
    }
    if (order.dispute) {
      throw new ConflictException({
        code: 'DISPUTE_EXISTS',
        message: 'Đơn hàng này đã có khiếu nại',
      });
    }
    if (order.status !== OrderStatus.DELIVERED) {
      throw new ConflictException({
        code: 'INVALID_ORDER_STATUS',
        message: 'Chỉ có thể mở khiếu nại khi đơn hàng ở trạng thái đã giao (trong 72h kiểm hàng)',
      });
    }

    const now = new Date();
    if (order.inspectionDeadline && order.inspectionDeadline <= now) {
      throw new ConflictException({
        code: 'INSPECTION_EXPIRED',
        message: 'Đã hết thời hạn 72 giờ kiểm hàng để mở khiếu nại',
      });
    }

    const sellerDeadline = new Date(
      now.getTime() + scaleHoursToMs(BR.SELLER_DISPUTE_RESPONSE_HOURS),
    );
    const slaDeadline = new Date(
      now.getTime() + scaleHoursToMs(BR.DISPUTE_SLA_DAYS * 24),
    );

    const dispute = await this.prisma.$transaction(async (tx) => {
      await this.stateMachine.transition(
        order.id,
        OrderStatus.DISPUTED,
        buyerId,
        `Người mua mở khiếu nại (${dto.reason}) — Đóng băng tiền ký quỹ Escrow`,
        tx,
      );

      return tx.dispute.create({
        data: {
          orderId: order.id,
          openedById: buyerId,
          reason: dto.reason,
          description: dto.description.trim(),
          status: DisputeStatus.OPEN,
          sellerDeadline,
          slaDeadline,
          evidences: {
            create: dto.evidences.map((e) => ({
              uploaderId: buyerId,
              url: e.url.trim(),
              type: e.type,
            })),
          },
        },
        include: {
          evidences: true,
        },
      });
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.DISPUTE_OPENED, {
      disputeId: dispute.id,
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
    });

    return dispute;
  }

  async respondBySeller(
    disputeId: number,
    sellerId: number,
    dto: RespondDisputeDto,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: { order: true },
    });

    if (!dispute) {
      throw new NotFoundException({
        code: 'DISPUTE_NOT_FOUND',
        message: 'Không tìm thấy khiếu nại',
      });
    }
    if (dispute.order.sellerId !== sellerId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người bán của đơn hàng mới được phản hồi khiếu nại này',
      });
    }
    if (dispute.status !== DisputeStatus.OPEN) {
      throw new ConflictException({
        code: 'DISPUTE_NOT_OPEN',
        message: 'Khiếu nại này đã được phản hồi hoặc đã xử lý',
      });
    }

    if (dto.action === 'PROPOSE_PARTIAL') {
      if (
        !dto.amount ||
        dto.amount <= 0 ||
        dto.amount >= dispute.order.total
      ) {
        throw new BadRequestException({
          code: 'INVALID_PROPOSAL_AMOUNT',
          message: `Số tiền đề xuất hoàn phải lớn hơn 0 và nhỏ hơn ${dispute.order.total}`,
        });
      }
    }

    const now = new Date();
    const order = dispute.order;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.evidences && dto.evidences.length > 0) {
        await tx.disputeEvidence.createMany({
          data: dto.evidences.map((e) => ({
            disputeId: dispute.id,
            uploaderId: sellerId,
            url: e.url.trim(),
            type: e.type,
          })),
        });
      }

      if (dto.action === 'ACCEPT_REFUND') {
        await this.escrowService.refund(
          order.id,
          order.total,
          tx,
          'Người bán chấp nhận hoàn tiền 100%',
        );
        await this.stateMachine.transition(
          order.id,
          OrderStatus.REFUNDED,
          sellerId,
          'Người bán chấp nhận khiếu nại và đồng ý hoàn tiền 100%',
          tx,
        );
        const resolved = await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: DisputeStatus.RESOLVED_REFUND,
            sellerResponse: dto.message.trim(),
            sellerRespondedAt: now,
            refundAmount: order.total,
            resolution: 'Người bán chấp nhận hoàn tiền 100% cho người mua',
            resolvedById: sellerId,
            resolvedAt: now,
          },
          include: { evidences: true },
        });
        await this.applySellerDisputePenalty(sellerId, dispute.reason, tx);
        return resolved;
      }

      return tx.dispute.update({
        where: { id: dispute.id },
        data: {
          status: DisputeStatus.SELLER_RESPONDED,
          sellerResponse: dto.message.trim(),
          sellerProposal:
            dto.action === 'PROPOSE_PARTIAL' ? Math.round(dto.amount!) : null,
          sellerRespondedAt: now,
        },
        include: { evidences: true },
      });
    });

    if (dto.action === 'ACCEPT_REFUND') {
      this.eventEmitter.emit(DOMAIN_EVENTS.DISPUTE_RESOLVED, {
        disputeId: dispute.id,
        orderId: order.id,
        buyerId: order.buyerId,
        sellerId: order.sellerId,
        result: 'REFUND',
      });
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
        orderId: order.id,
        buyerId: order.buyerId,
        sellerId: order.sellerId,
        reason: 'Người bán chấp nhận hoàn tiền 100%',
        refundAmount: order.total,
      });
    }

    return updated;
  }

  async resolveByAdmin(
    disputeId: number,
    adminId: number,
    dto: ResolveDisputeDto,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: { order: true },
    });

    if (!dispute) {
      throw new NotFoundException({
        code: 'DISPUTE_NOT_FOUND',
        message: 'Không tìm thấy khiếu nại',
      });
    }

    const resolvableStatuses: DisputeStatus[] = [
      DisputeStatus.OPEN,
      DisputeStatus.SELLER_RESPONDED,
      DisputeStatus.UNDER_REVIEW,
    ];
    if (!resolvableStatuses.includes(dispute.status)) {
      throw new ConflictException({
        code: 'DISPUTE_ALREADY_RESOLVED',
        message: 'Khiếu nại này đã được phân xử trước đó',
      });
    }

    const order = dispute.order;
    if (dto.result === 'PARTIAL') {
      if (
        !dto.refundAmount ||
        dto.refundAmount <= 0 ||
        dto.refundAmount >= order.total
      ) {
        throw new BadRequestException({
          code: 'INVALID_PARTIAL_REFUND_AMOUNT',
          message: `Số tiền hoàn một phần phải lớn hơn 0 và nhỏ hơn ${order.total}`,
        });
      }
    }

    const now = new Date();
    const resText = dto.resolution.trim();

    const txResult = await this.prisma.$transaction(async (tx) => {
      if (dto.result === 'REFUND') {
        await this.escrowService.refund(
          order.id,
          order.total,
          tx,
          'Admin phân xử hoàn toàn bộ',
        );
        await this.stateMachine.transition(
          order.id,
          OrderStatus.REFUNDED,
          adminId,
          `Admin phân xử hoàn tiền 100%: ${resText}`,
          tx,
        );
        const updatedDispute = await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: DisputeStatus.RESOLVED_REFUND,
            resolution: resText,
            refundAmount: order.total,
            resolvedById: adminId,
            resolvedAt: now,
          },
          include: { evidences: true },
        });
        await this.applySellerDisputePenalty(order.sellerId, dispute.reason, tx);
        return { dispute: updatedDispute, releaseNet: 0 };
      }

      if (dto.result === 'PARTIAL') {
        const refundAmt = Math.round(dto.refundAmount!);
        const partial = await this.escrowService.resolvePartial(
          order.id,
          refundAmt,
          tx,
          'Admin phân xử hoàn một phần',
        );
        await this.stateMachine.transition(
          order.id,
          OrderStatus.PARTIAL_REFUND,
          adminId,
          `Admin phân xử hoàn ${refundAmt.toLocaleString('vi-VN')}đ cho người mua: ${resText}`,
          tx,
        );
        const updatedDispute = await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: DisputeStatus.RESOLVED_PARTIAL,
            resolution: resText,
            refundAmount: refundAmt,
            resolvedById: adminId,
            resolvedAt: now,
          },
          include: { evidences: true },
        });
        await this.applySellerDisputePenalty(order.sellerId, dispute.reason, tx);
        return { dispute: updatedDispute, releaseNet: partial.sellerNet };
      }

      // REJECT: bác khiếu nại → giải ngân cho người bán
      await this.stateMachine.transition(
        order.id,
        OrderStatus.COMPLETED,
        adminId,
        `Admin bác khiếu nại, hoàn tất đơn: ${resText}`,
        tx,
        { completedAt: now },
      );
      const releaseRes = await this.escrowService.release(order.id, tx);
      await this.stateMachine.transition(
        order.id,
        OrderStatus.RELEASED,
        null,
        `Giải ngân ${releaseRes.sellerNet.toLocaleString('vi-VN')}đ vào số dư chờ 24h ${PENDING_SETTLE_MARKER}`,
        tx,
        { releasedAt: now },
      );
      const updatedDispute = await tx.dispute.update({
        where: { id: dispute.id },
        data: {
          status: DisputeStatus.RESOLVED_REJECT,
          resolution: resText,
          refundAmount: 0,
          resolvedById: adminId,
          resolvedAt: now,
        },
        include: { evidences: true },
      });
      return { dispute: updatedDispute, releaseNet: releaseRes.sellerNet };
    });

    this.eventEmitter.emit(DOMAIN_EVENTS.DISPUTE_RESOLVED, {
      disputeId: dispute.id,
      orderId: order.id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      result: dto.result,
    });

    if (dto.result === 'REFUND' || dto.result === 'PARTIAL') {
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
        orderId: order.id,
        buyerId: order.buyerId,
        sellerId: order.sellerId,
        reason: resText,
        refundAmount:
          dto.result === 'REFUND' ? order.total : Math.round(dto.refundAmount!),
      });
    } else {
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_COMPLETED, {
        orderId: order.id,
        buyerId: order.buyerId,
        sellerId: order.sellerId,
        subtotal: order.subtotal,
      });
      this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_RELEASED, {
        orderId: order.id,
        sellerId: order.sellerId,
        netAmount: txResult.releaseNet,
      });
    }

    return txResult;
  }

  async autoResolveExpiredSellerDeadlines(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.dispute.findMany({
      where: {
        status: DisputeStatus.OPEN,
        sellerDeadline: { lte: now },
      },
      include: { order: true },
      take: 100,
    });

    let count = 0;
    for (const dispute of expired) {
      const order = dispute.order;
      const resolution =
        'Tự động xử người mua thắng do người bán quá hạn 48h không phản hồi (BR-52)';
      try {
        await this.prisma.$transaction(async (tx) => {
          await this.escrowService.refund(
            order.id,
            order.total,
            tx,
            'Quá hạn 48h người bán phản hồi khiếu nại',
          );
          await this.stateMachine.transition(
            order.id,
            OrderStatus.REFUNDED,
            null,
            resolution,
            tx,
          );
          await tx.dispute.update({
            where: { id: dispute.id },
            data: {
              status: DisputeStatus.RESOLVED_REFUND,
              resolution,
              refundAmount: order.total,
              resolvedById: null,
              resolvedAt: now,
            },
          });
          await this.applySellerDisputePenalty(
            order.sellerId,
            dispute.reason,
            tx,
          );
        });

        this.eventEmitter.emit(DOMAIN_EVENTS.DISPUTE_RESOLVED, {
          disputeId: dispute.id,
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          result: 'REFUND',
        });
        this.eventEmitter.emit(DOMAIN_EVENTS.ORDER_REFUNDED, {
          orderId: order.id,
          buyerId: order.buyerId,
          sellerId: order.sellerId,
          reason: resolution,
          refundAmount: order.total,
        });
        count++;
      } catch (err) {
        console.error(
          `[DisputesCron] Failed auto-resolve dispute=${dispute.id}`,
          err,
        );
      }
    }
    return count;
  }

  async listAdminDisputes(query: ListAdminDisputesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;

    const where: Prisma.DisputeWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q && query.q.trim()
        ? {
            order: {
              code: { contains: query.q.trim(), mode: 'insensitive' },
            },
          }
        : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.dispute.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          evidences: { orderBy: { createdAt: 'asc' } },
          order: {
            include: {
              buyer: {
                select: { id: true, fullName: true, username: true, email: true },
              },
              seller: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                  email: true,
                  reputationScore: true,
                  riskFlag: true,
                },
              },
              escrow: {
                select: { status: true, amountHeld: true, refundedAmount: true },
              },
              items: {
                include: {
                  listing: {
                    select: {
                      slug: true,
                      images: { orderBy: { position: 'asc' }, take: 1 },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.dispute.count({ where }),
      this.prisma.dispute.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const counts: Record<string, number> = { ALL: 0 };
    for (const g of grouped) {
      counts[g.status] = g._count._all;
      counts.ALL += g._count._all;
    }

    return {
      items,
      counts,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getAdminDisputeDetail(disputeId: number) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: {
        evidences: { orderBy: { createdAt: 'asc' } },
        order: {
          include: {
            buyer: {
              select: {
                id: true,
                fullName: true,
                username: true,
                email: true,
                phone: true,
              },
            },
            seller: {
              select: {
                id: true,
                fullName: true,
                username: true,
                email: true,
                phone: true,
                reputationScore: true,
                riskFlag: true,
              },
            },
            escrow: true,
            shipment: true,
            items: {
              include: {
                listing: {
                  select: {
                    slug: true,
                    images: { orderBy: { position: 'asc' }, take: 1 },
                  },
                },
              },
            },
            history: { orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });

    if (!dispute) {
      throw new NotFoundException({
        code: 'DISPUTE_NOT_FOUND',
        message: 'Không tìm thấy khiếu nại',
      });
    }

    return dispute;
  }
}

