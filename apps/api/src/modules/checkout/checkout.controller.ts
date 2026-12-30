import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../common';
import { CheckoutService, UtmMeta } from './checkout.service';
import { CheckoutQuoteDto, CreateCheckoutDto } from './dto/checkout.dto';

function parseUtm(raw: unknown): UtmMeta {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    return JSON.parse(raw) as UtmMeta;
  } catch {
    try {
      return JSON.parse(decodeURIComponent(raw)) as UtmMeta;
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
  return req.ip || '127.0.0.1';
}

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @HttpCode(HttpStatus.OK)
  @Post('quote')
  quote(@CurrentUser('id') userId: number, @Body() dto: CheckoutQuoteDto) {
    return this.checkoutService.quote(userId, dto);
  }

  @Post()
  create(
    @CurrentUser('id') userId: number,
    @Body() dto: CreateCheckoutDto,
    @Req() req: Request,
  ) {
    return this.checkoutService.createCheckout(userId, dto, {
      ip: getClientIp(req),
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : null,
      utm: parseUtm(req.cookies?.rl_utm),
    });
  }
}

