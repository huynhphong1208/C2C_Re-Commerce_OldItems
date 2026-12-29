import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as crypto from 'crypto';
import { Request } from 'express';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function generateCsrfToken(secret: string): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', secret).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
}

export function verifyCsrfSignature(token: string, secret: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [nonce, sig] = parts;
  if (!nonce || !sig) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(nonce).digest('hex');
  const a = Buffer.from(sig, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipCsrf) {
      return true;
    }

    const cookieToken = request.cookies?.csrf_token;
    const headerRaw = request.headers['x-csrf-token'];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (
      typeof cookieToken !== 'string' ||
      typeof headerToken !== 'string' ||
      cookieToken.length === 0 ||
      headerToken.length === 0
    ) {
      throw new ForbiddenException({
        code: 'CSRF_INVALID',
        message: 'CSRF token không hợp lệ',
      });
    }

    const a = Buffer.from(cookieToken, 'utf-8');
    const b = Buffer.from(headerToken, 'utf-8');
    const tokensMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
    const secret = this.configService.get<string>('CSRF_SECRET') || '';

    if (!tokensMatch || !secret || !verifyCsrfSignature(cookieToken, secret)) {
      throw new ForbiddenException({
        code: 'CSRF_INVALID',
        message: 'CSRF token không hợp lệ',
      });
    }

    return true;
  }
}

