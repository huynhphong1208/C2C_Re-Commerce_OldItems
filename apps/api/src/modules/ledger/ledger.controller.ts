import { Controller, Get } from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Roles } from '../../common';
import { LedgerService } from './ledger.service';

@Roles(Role.ADMIN)
@Controller('admin/ledger')
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('reconcile')
  reconcile() {
    return this.ledgerService.reconcile();
  }
}

