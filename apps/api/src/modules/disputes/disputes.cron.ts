import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DisputesService } from './disputes.service';

@Injectable()
export class DisputesCron {
  constructor(private readonly disputesService: DisputesService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async autoResolveExpired() {
    try {
      const count =
        await this.disputesService.autoResolveExpiredSellerDeadlines();
      if (count > 0) {
        console.log(`[DisputesCron] auto-resolved ${count} expired disputes`);
      }
    } catch (err) {
      console.error('[DisputesCron] error:', err);
    }
  }
}

