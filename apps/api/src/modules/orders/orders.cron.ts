import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OrdersService } from './orders.service';

@Injectable()
export class OrdersCron {
  constructor(private readonly ordersService: OrdersService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runOrderLifecycleJobs() {
    try {
      const cancelled = await this.ordersService.autoCancelExpiredShipments();
      const completed =
        await this.ordersService.autoCompleteExpiredInspections();
      const settled = await this.ordersService.settlePendingWallets();
      if (cancelled > 0 || completed > 0 || settled > 0) {
        console.log(
          `[OrdersCron] cancelled=${cancelled}, completed=${completed}, settled=${settled}`,
        );
      }
    } catch (err) {
      console.error('[OrdersCron] lifecycle error:', err);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runNightlyReconcile() {
    try {
      const res = await this.ordersService.reconcileLedgerAndAudit();
      console.log(
        `[OrdersCron] nightly ledger reconcile: ${res.status} (diff=${res.difference})`,
      );
    } catch (err) {
      console.error('[OrdersCron] reconcile error:', err);
    }
  }
}

