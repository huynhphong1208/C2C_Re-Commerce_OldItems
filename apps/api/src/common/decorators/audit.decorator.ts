import { SetMetadata } from '@nestjs/common';

export const AUDIT_ACTION_KEY = 'auditAction';

export interface AuditMetadata {
  action: string;
  entity?: string;
}

export const Audit = (action: string, entity?: string) =>
  SetMetadata(AUDIT_ACTION_KEY, { action, entity } as AuditMetadata);

