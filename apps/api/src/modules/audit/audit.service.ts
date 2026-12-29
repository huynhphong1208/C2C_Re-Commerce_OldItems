import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  actorId?: number | null;
  action: string;
  entity: string;
  entityId?: string | number | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId != null ? String(input.entityId) : null,
          before: input.before,
          after: input.after,
          ip: input.ip ?? null,
        },
      });
    } catch (err) {
      console.error('Failed to write audit log:', err);
    }
  }
}

