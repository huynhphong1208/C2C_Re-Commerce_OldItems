import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

export interface AccessTokenPayload {
  sub: number;
  role: string;
  tv: number;
  type: 'access' | 'socket';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.extractToken(request);

    if (isPublic) {
      if (token) {
        const user = await this.resolveUserFromToken(token).catch(() => null);
        if (user) {
          request.user = user;
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
      });
    }

    const user = await this.resolveUserFromToken(token);
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
      });
    }

    request.user = user;
    return true;
  }

  private extractToken(request: Request): string | undefined {
    const cookieToken = request.cookies?.access_token;
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return cookieToken;
    }

    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }

    return undefined;
  }

  private async resolveUserFromToken(token: string): Promise<AuthUser | null> {
    const secret = this.configService.get<string>('JWT_ACCESS_SECRET');
    if (!secret) {
      return null;
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret,
      });
    } catch {
      return null;
    }

    if (!payload || payload.type !== 'access' || typeof payload.sub !== 'number') {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        username: true,
        phone: true,
        phoneVerified: true,
        kycStatus: true,
        role: true,
        avatarUrl: true,
        bio: true,
        province: true,
        reputationScore: true,
        riskFlag: true,
        referralCode: true,
        greenPoints: true,
        tokenVersion: true,
        isLocked: true,
        lockedUntil: true,
      },
    });

    if (!user) {
      return null;
    }
    if (user.tokenVersion !== payload.tv) {
      return null;
    }
    if (user.isLocked || (user.lockedUntil && user.lockedUntil > new Date())) {
      return null;
    }

    const { isLocked: _l, lockedUntil: _lu, ...safeUser } = user;
    return safeUser as AuthUser;
  }
}

