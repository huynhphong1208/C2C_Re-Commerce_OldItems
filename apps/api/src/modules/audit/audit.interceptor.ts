import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import {
  AUDIT_ACTION_KEY,
  AuditMetadata,
  AuthUser,
} from '../../common';
import { AuditService } from './audit.service';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'socketToken',
  'csrfToken',
  'code',
]);

function sanitize(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = sanitize(val);
    }
  }
  return result;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const meta = this.reflector.getAllAndOverride<AuditMetadata | undefined>(
      AUDIT_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!meta) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser | undefined;
    const entity = meta.entity || req.baseUrl || 'Unknown';
    const entityId = req.params?.id ?? req.params?.code ?? user?.id ?? null;
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      null;
    const sanitizedBody = req.body ? sanitize(req.body) : undefined;

    return next.handle().pipe(
      tap(() => {
        void this.auditService.log({
          actorId: user?.id ?? null,
          action: meta.action,
          entity,
          entityId,
          after: sanitizedBody as any,
          ip,
        });
      }),
    );
  }
}

