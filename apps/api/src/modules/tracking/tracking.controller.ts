import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import * as crypto from 'crypto';
import { Request } from 'express';
import { AuthUser, CurrentUser, Public, SkipCsrf } from '../../common';
import { TrackEventItemDto } from './dto/track.dto';
import { TrackingService } from './tracking.service';

interface UtmCookie {
  source?: string;
  medium?: string;
  campaign?: string;
}

function parseUtmCookie(raw: unknown): UtmCookie {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as UtmCookie;
    return {};
  } catch {
    try {
      return JSON.parse(decodeURIComponent(raw)) as UtmCookie;
    } catch {
      return {};
    }
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

@Controller('track')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { ttl: 60000, limit: 60 } })
  @HttpCode(HttpStatus.OK)
  @Post()
  async track(
    @Body() body: unknown,
    @Req() req: Request,
    @CurrentUser() user?: AuthUser,
  ) {
    let parsedBody: unknown = body;
    if (typeof body === 'string') {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        return { recorded: 0 };
      }
    }

    const items = (
      Array.isArray(parsedBody) ? parsedBody : parsedBody ? [parsedBody] : []
    ) as TrackEventItemDto[];

    const cookieSid = req.cookies?.rl_sid;
    const sessionId =
      typeof cookieSid === 'string' && cookieSid.trim()
        ? cookieSid.trim().slice(0, 128)
        : `anon-${crypto.randomUUID()}`;

    const utm = parseUtmCookie(req.cookies?.rl_utm);

    return this.trackingService.recordBatch(items, {
      sessionId,
      userId: user?.id ?? null,
      utmSource: utm.source ?? null,
      utmMedium: utm.medium ?? null,
      utmCampaign: utm.campaign ?? null,
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : null,
      ip: getClientIp(req),
    });
  }
}

