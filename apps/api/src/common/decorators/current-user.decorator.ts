import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { KycStatus, Role } from '@reloop/shared';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  username: string;
  phone: string | null;
  phoneVerified: boolean;
  kycStatus: KycStatus;
  role: Role;
  avatarUrl: string | null;
  bio: string | null;
  province: string | null;
  reputationScore: number;
  riskFlag: boolean;
  referralCode: string;
  greenPoints: number;
  tokenVersion: number;
}

export const CurrentUser = createParamDecorator(
  (field: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;
    if (!user) {
      return undefined;
    }
    return field ? user[field] : user;
  },
);

