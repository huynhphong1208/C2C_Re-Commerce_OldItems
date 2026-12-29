import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { BR, DOMAIN_EVENTS } from '@reloop/shared';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { Request, Response } from 'express';
import {
  AccessTokenPayload,
  AuthUser,
  generateCsrfToken,
} from '../../common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

interface RefreshTokenPayload {
  sub: number;
  tv: number;
  type: 'refresh';
}

interface OtpEntry {
  phone: string;
  code: string;
  expiresAt: number;
}

const ACCESS_COOKIE_MAX_AGE = 15 * 60 * 1000; // 15 phút
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 ngày
const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút

const SAFE_USER_SELECT = {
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
} as const;

@Injectable()
export class AuthService {
  private readonly otpStore = new Map<number, OtpEntry>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  private get isProd(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  private get accessSecret(): string {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  private get refreshSecret(): string {
    return this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
  }

  private get csrfSecret(): string {
    return this.configService.getOrThrow<string>('CSRF_SECRET');
  }

  issueCsrfCookie(res: Response): string {
    const csrfToken = generateCsrfToken(this.csrfSecret);
    res.cookie('csrf_token', csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      secure: this.isProd,
      maxAge: REFRESH_COOKIE_MAX_AGE,
      path: '/',
    });
    return csrfToken;
  }

  private async issueAuthCookies(
    res: Response,
    user: { id: number; role: string; tokenVersion: number },
  ): Promise<void> {
    const accessPayload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
      type: 'access',
    };
    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      tv: user.tokenVersion,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.accessSecret,
        expiresIn: '15m',
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: '7d',
      }),
    ]);

    res.cookie('access_token', accessToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.isProd,
      maxAge: ACCESS_COOKIE_MAX_AGE,
      path: '/',
    });
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.isProd,
      maxAge: REFRESH_COOKIE_MAX_AGE,
      path: '/api/v1/auth',
    });
    this.issueCsrfCookie(res);
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/api/v1/auth' });
    res.clearCookie('csrf_token', { path: '/' });
  }

  private generateReferralCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }

  private async logLogin(
    email: string,
    ip: string,
    userAgent: string | null,
    success: boolean,
    reason: string,
    userId?: number | null,
  ): Promise<void> {
    try {
      await this.prisma.loginLog.create({
        data: {
          userId: userId ?? null,
          email,
          ip,
          userAgent,
          success,
          reason,
        },
      });
    } catch (err) {
      console.error('Failed to write login log:', err);
    }
  }

  private stripInternalFields(user: any) {
    const { tokenVersion: _tv, ...rest } = user;
    return rest;
  }

  async register(dto: RegisterDto, ip: string, res: Response) {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
      select: { email: true, username: true },
    });

    if (existing) {
      if (existing.email === email) {
        throw new ConflictException({
          code: 'EMAIL_EXISTS',
          message: 'Email đã được đăng ký',
        });
      }
      throw new ConflictException({
        code: 'USERNAME_EXISTS',
        message: 'Tên người dùng đã tồn tại',
      });
    }

    let referredById: number | null = null;
    const refCode = dto.referralCode?.trim().toUpperCase();
    if (refCode) {
      const referrer = await this.prisma.user.findUnique({
        where: { referralCode: refCode },
        select: { id: true },
      });
      if (referrer) {
        referredById = referrer.id;
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const referralCode = this.generateReferralCode();

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName.trim(),
          username,
          referralCode,
          referredById,
        },
        select: SAFE_USER_SELECT,
      });

      await tx.wallet.create({
        data: {
          userId: created.id,
          available: 0,
          pending: 0,
        },
      });

      return created;
    });

    await this.issueAuthCookies(res, user);

    this.eventEmitter.emit(DOMAIN_EVENTS.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      referralCode: refCode || undefined,
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'REGISTER',
      entity: 'User',
      entityId: user.id,
      after: { email: user.email, username: user.username },
      ip,
    });

    return { user: this.stripInternalFields(user) };
  }

  async login(
    dto: LoginDto,
    ip: string,
    userAgent: string | null,
    res: Response,
  ) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...SAFE_USER_SELECT,
        passwordHash: true,
        isLocked: true,
        lockedUntil: true,
        failedLoginCount: true,
      },
    });

    if (!user) {
      await this.logLogin(email, ip, userAgent, false, 'NOT_FOUND', null);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    const now = new Date();
    if (user.isLocked || (user.lockedUntil && user.lockedUntil > now)) {
      await this.logLogin(email, ip, userAgent, false, 'LOCKED', user.id);
      throw new ForbiddenException({
        code: 'ACCOUNT_LOCKED',
        message: `Tài khoản đang bị tạm khóa. Vui lòng thử lại sau ${BR.LOGIN.LOCK_MINUTES} phút.`,
      });
    }

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      const failed = user.failedLoginCount + 1;
      const shouldLock = failed >= BR.LOGIN.MAX_FAILED;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + BR.LOGIN.LOCK_MINUTES * 60 * 1000)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: shouldLock ? 0 : failed,
          lockedUntil,
        },
      });

      await this.logLogin(
        email,
        ip,
        userAgent,
        false,
        shouldLock ? 'LOCKED' : 'WRONG_PASSWORD',
        user.id,
      );

      if (shouldLock) {
        throw new ForbiddenException({
          code: 'ACCOUNT_LOCKED',
          message: `Bạn đã nhập sai mật khẩu ${BR.LOGIN.MAX_FAILED} lần. Tài khoản bị khóa ${BR.LOGIN.LOCK_MINUTES} phút.`,
        });
      }

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không đúng',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });

    await this.logLogin(email, ip, userAgent, true, 'OK', user.id);
    await this.auditService.log({
      actorId: user.id,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ip,
    });

    await this.issueAuthCookies(res, user);

    const {
      passwordHash: _pw,
      isLocked: _l,
      lockedUntil: _lu,
      failedLoginCount: _flc,
      ...safeUser
    } = user;

    return { user: this.stripInternalFields(safeUser) };
  }

  async refresh(refreshToken: string | undefined, res: Response) {
    if (!refreshToken) {
      this.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_MISSING',
        message: 'Thiếu refresh token',
      });
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        { secret: this.refreshSecret },
      );
    } catch {
      this.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_INVALID',
        message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
      });
    }

    if (!payload || payload.type !== 'refresh' || typeof payload.sub !== 'number') {
      this.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_INVALID',
        message: 'Refresh token không hợp lệ',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        ...SAFE_USER_SELECT,
        isLocked: true,
        lockedUntil: true,
      },
    });

    if (
      !user ||
      user.tokenVersion !== payload.tv ||
      user.isLocked ||
      (user.lockedUntil && user.lockedUntil > new Date())
    ) {
      this.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_REVOKED',
        message: 'Phiên đăng nhập đã bị thu hồi',
      });
    }

    await this.issueAuthCookies(res, user);

    const { isLocked: _l, lockedUntil: _lu, ...safeUser } = user;
    return { user: this.stripInternalFields(safeUser) };
  }

  async logout(req: Request, ip: string, res: Response) {
    let userId: number | null = null;
    const accessToken = req.cookies?.access_token as string | undefined;
    const refreshToken = req.cookies?.refresh_token as string | undefined;

    if (accessToken) {
      try {
        const p = await this.jwtService.verifyAsync<AccessTokenPayload>(
          accessToken,
          { secret: this.accessSecret },
        );
        userId = p.sub;
      } catch {
        // ignore invalid/expired access token
      }
    }

    if (!userId && refreshToken) {
      try {
        const p = await this.jwtService.verifyAsync<RefreshTokenPayload>(
          refreshToken,
          { secret: this.refreshSecret },
        );
        userId = p.sub;
      } catch {
        // ignore invalid refresh token
      }
    }

    if (userId) {
      await this.prisma.user
        .update({
          where: { id: userId },
          data: { tokenVersion: { increment: 1 } },
        })
        .catch(() => undefined);

      await this.auditService.log({
        actorId: userId,
        action: 'LOGOUT',
        entity: 'User',
        entityId: userId,
        ip,
      });
    }

    this.clearAuthCookies(res);
    return { loggedOut: true };
  }

  async getMe(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...SAFE_USER_SELECT,
        wallet: {
          select: {
            available: true,
            pending: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Tài khoản không tồn tại',
      });
    }

    return this.stripInternalFields(user);
  }

  async createSocketToken(user: AuthUser) {
    const payload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
      type: 'socket',
    };
    const token = await this.jwtService.signAsync(payload, {
      secret: this.accessSecret,
      expiresIn: '5m',
    });
    return { token, expiresIn: 300 };
  }

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    res: Response,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        passwordHash: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Tài khoản không tồn tại',
      });
    }

    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) {
      throw new BadRequestException({
        code: 'WRONG_CURRENT_PASSWORD',
        message: 'Mật khẩu hiện tại không đúng',
      });
    }

    const newHash = await bcrypt.hash(dto.newPassword, 12);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        role: true,
        tokenVersion: true,
      },
    });

    await this.issueAuthCookies(res, updated);
    return { changed: true };
  }

  async sendOtp(userId: number, dto: SendOtpDto) {
    const code = String(crypto.randomInt(100000, 1000000));
    this.otpStore.set(userId, {
      phone: dto.phone,
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
    });

    console.log(`[MOCK OTP] userId=${userId} phone=${dto.phone} code=${code}`);

    const response: { sent: boolean; expiresInSeconds: number; devOtp?: string } = {
      sent: true,
      expiresInSeconds: OTP_TTL_MS / 1000,
    };

    if (!this.isProd) {
      response.devOtp = code;
    }

    return response;
  }

  async verifyOtp(userId: number, dto: VerifyOtpDto, ip: string) {
    const entry = this.otpStore.get(userId);
    if (!entry || entry.expiresAt < Date.now()) {
      this.otpStore.delete(userId);
      throw new BadRequestException({
        code: 'OTP_EXPIRED',
        message: 'Mã OTP đã hết hạn hoặc chưa được gửi',
      });
    }

    const a = Buffer.from(entry.code, 'utf-8');
    const b = Buffer.from(dto.code, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message: 'Mã OTP không chính xác',
      });
    }

    this.otpStore.delete(userId);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        phone: entry.phone,
        phoneVerified: true,
      },
      select: SAFE_USER_SELECT,
    });

    await this.auditService.log({
      actorId: userId,
      action: 'VERIFY_PHONE',
      entity: 'User',
      entityId: userId,
      after: { phone: entry.phone, phoneVerified: true },
      ip,
    });

    return { verified: true, user: this.stripInternalFields(updated) };
  }
}

