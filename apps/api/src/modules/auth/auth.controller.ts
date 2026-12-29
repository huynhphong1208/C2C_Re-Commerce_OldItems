import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  Audit,
  AuthUser,
  CurrentUser,
  Public,
  SkipCsrf,
} from '../../common';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @SkipCsrf()
  @Get('csrf')
  getCsrf(@Res({ passthrough: true }) res: Response) {
    const csrfToken = this.authService.issueCsrfCookie(res);
    return { csrfToken };
  }

  @Public()
  @SkipCsrf()
  @Post('register')
  register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.register(dto, getClientIp(req), res);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ua =
      typeof req.headers['user-agent'] === 'string'
        ? req.headers['user-agent']
        : null;
    return this.authService.login(dto, getClientIp(req), ua, res);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    return this.authService.refresh(refreshToken, res);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.logout(req, getClientIp(req), res);
  }

  @Get('me')
  getMe(@CurrentUser('id') userId: number) {
    return this.authService.getMe(userId);
  }

  @Get('socket-token')
  getSocketToken(@CurrentUser() user: AuthUser) {
    return this.authService.createSocketToken(user);
  }

  @Audit('CHANGE_PASSWORD', 'User')
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(
    @CurrentUser('id') userId: number,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.changePassword(userId, dto, res);
  }

  @Throttle({ default: { ttl: 3600000, limit: 3 } })
  @Post('otp/send')
  sendOtp(@CurrentUser('id') userId: number, @Body() dto: SendOtpDto) {
    return this.authService.sendOtp(userId, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('otp/verify')
  verifyOtp(
    @CurrentUser('id') userId: number,
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
  ) {
    return this.authService.verifyOtp(userId, dto, getClientIp(req));
  }
}

