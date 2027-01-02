import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import { DOMAIN_EVENTS, OrderPaidPayload } from '@reloop/shared';
import * as crypto from 'crypto';
import { UAParser } from 'ua-parser-js';
import { PrismaService } from '../../prisma/prisma.service';
import { TrackEventItemDto } from './dto/track.dto';
import {
  ALLOWED_TRACK_EVENTS,
  MAX_TRACK_BATCH_SIZE,
} from './tracking.constants';

export interface TrackRequestContext {
  sessionId: string;
  userId?: number | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  userAgent?: string | null;
  ip?: string | null;
}

@Injectable()
export class TrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private hashIp(ip?: string | null): string | null {
    if (!ip) return null;
    const salt =
      this.configService.get<string>('CSRF_SECRET') || 'reloop-track-salt';
    return crypto
      .createHash('sha256')
      .update(`${ip}:${salt}`)
      .digest('hex')
      .slice(0, 32);
  }

  private detectDeviceType(userAgent?: string | null): 'mobile' | 'tablet' | 'desktop' {
    if (!userAgent) return 'desktop';
    const parser = new UAParser(userAgent);
    const type = parser.getDevice().type;
    if (type === 'mobile') return 'mobile';
    if (type === 'tablet') return 'tablet';
    return 'desktop';
  }

  private toIntOrNull(v: unknown): number | null {
    if (typeof v === 'number' && Number.isInteger(v)) return v;
    if (typeof v === 'string' && /^\d+$/.test(v)) return Number(v);
    return null;
  }

  private toStrOrNull(v: unknown, maxLen = 120): string | null {
    if (typeof v !== 'string') return null;
    const t = v.trim();
    return t ? t.slice(0, maxLen) : null;
  }

  async recordBatch(items: TrackEventItemDto[], ctx: TrackRequestContext) {
    const sliced = items.slice(0, MAX_TRACK_BATCH_SIZE);
    const deviceType = this.detectDeviceType(ctx.userAgent);
    const ipHash = this.hashIp(ctx.ip);

    const rows: Prisma.EventCreateManyInput[] = [];

    for (const item of sliced) {
      if (!item || typeof item.name !== 'string') continue;
      if (!ALLOWED_TRACK_EVENTS.has(item.name)) continue;

      const props =
        item.props && typeof item.props === 'object' ? item.props : {};

      const listingId =
        this.toIntOrNull(item.listingId) ?? this.toIntOrNull(props.listingId);
      const orderId =
        this.toIntOrNull(item.orderId) ?? this.toIntOrNull(props.orderId);
      const value =
        this.toIntOrNull(item.value) ?? this.toIntOrNull(props.value);

      const utmSource =
        this.toStrOrNull(ctx.utmSource) ??
        this.toStrOrNull(props.utmSource) ??
        this.toStrOrNull(props.utm_source);
      const utmMedium =
        this.toStrOrNull(ctx.utmMedium) ??
        this.toStrOrNull(props.utmMedium) ??
        this.toStrOrNull(props.utm_medium);
      const utmCampaign =
        this.toStrOrNull(ctx.utmCampaign) ??
        this.toStrOrNull(props.utmCampaign) ??
        this.toStrOrNull(props.utm_campaign);

      const pageUrl =
        typeof item.pageUrl === 'string' && item.pageUrl.trim()
          ? item.pageUrl.trim().slice(0, 1000)
          : '/';
      const referrer = this.toStrOrNull(item.referrer, 1000);

      rows.push({
        sessionId: ctx.sessionId,
        userId: ctx.userId ?? null,
        name: item.name,
        listingId,
        orderId,
        pageUrl,
        referrer,
        utmSource,
        utmMedium,
        utmCampaign,
        deviceType,
        value,
        props: Object.keys(props).length > 0 ? (props as Prisma.InputJsonValue) : undefined,
        ipHash,
      });
    }

    if (rows.length === 0) {
      return { recorded: 0 };
    }

    const res = await this.prisma.event.createMany({ data: rows });
    return { recorded: res.count };
  }

  @OnEvent(DOMAIN_EVENTS.ORDER_PAID)
  async handleOrderPaid(payload: OrderPaidPayload) {
    try {
      const orderIds = Array.isArray(payload.orderIds) ? payload.orderIds : [];
      if (orderIds.length === 0) return;

      const orders = await this.prisma.order.findMany({
        where: { id: { in: orderIds } },
        select: {
          id: true,
          buyerId: true,
          total: true,
          utmSource: true,
          utmMedium: true,
          utmCampaign: true,
          deviceType: true,
        },
      });

      const data: Prisma.EventCreateManyInput[] =
        orders.length > 0
          ? orders.map((order) => ({
              sessionId: `server-payment-${payload.paymentId}`,
              userId: order.buyerId,
              name: 'purchase',
              orderId: order.id,
              pageUrl: '/thanh-toan/ket-qua',
              utmSource: order.utmSource ?? payload.utmSource ?? 'direct',
              utmMedium: order.utmMedium ?? null,
              utmCampaign: order.utmCampaign ?? null,
              deviceType: order.deviceType ?? 'desktop',
              value: order.total,
              props: { paymentId: payload.paymentId, source: 'server' },
            }))
          : orderIds.map((orderId) => ({
              sessionId: `server-payment-${payload.paymentId}`,
              userId: payload.buyerId,
              name: 'purchase',
              orderId,
              pageUrl: '/thanh-toan/ket-qua',
              utmSource: payload.utmSource ?? 'direct',
              deviceType: 'desktop',
              value: payload.amount,
              props: { paymentId: payload.paymentId, source: 'server' },
            }));

      await this.prisma.event.createMany({ data });
    } catch (err) {
      console.error('Failed to record server-side purchase event:', err);
    }
  }
}

