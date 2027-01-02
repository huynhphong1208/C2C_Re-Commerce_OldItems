import { Controller, Get, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '@reloop/shared';
import { Roles } from '../../common';
import { PrismaService } from '../../prisma/prisma.service';

@Roles(Role.ADMIN)
@Controller('admin')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('audit-logs')
  async listAuditLogs(
    @Query('action') action?: string,
    @Query('entity') entity?: string,
    @Query('q') q?: string,
    @Query('page') pageRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const page = Math.max(1, Number(pageRaw) || 1);
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      ...(action && action.trim() ? { action: action.trim() } : {}),
      ...(entity && entity.trim() ? { entity: entity.trim() } : {}),
      ...(q && q.trim()
        ? {
            OR: [
              { ip: { contains: q.trim(), mode: 'insensitive' } },
              { entityId: { contains: q.trim(), mode: 'insensitive' } },
              { action: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, actionGroups] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.groupBy({
        by: ['action'],
        _count: { _all: true },
        orderBy: { action: 'asc' },
      }),
    ]);

    const actorIds = Array.from(
      new Set(
        items
          .map((i) => i.actorId)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );
    const actors =
      actorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, email: true, fullName: true, username: true },
          })
        : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));

    return {
      items: items.map((item) => ({
        ...item,
        actor: item.actorId ? (actorMap.get(item.actorId) ?? null) : null,
      })),
      actions: actionGroups.map((g) => g.action),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  @Get('login-logs')
  async listLoginLogs(
    @Query('success') successRaw?: string,
    @Query('ip') ip?: string,
    @Query('email') email?: string,
    @Query('page') pageRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const page = Math.max(1, Number(pageRaw) || 1);
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.LoginLogWhereInput = {
      ...(successRaw === 'true'
        ? { success: true }
        : successRaw === 'false'
          ? { success: false }
          : {}),
      ...(ip && ip.trim()
        ? { ip: { contains: ip.trim(), mode: 'insensitive' } }
        : {}),
      ...(email && email.trim()
        ? { email: { contains: email.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.loginLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.loginLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}

