import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OffersService } from './offers.service';

@Injectable()
export class OffersCron {
  private readonly logger = new Logger(OffersCron.name);

  constructor(private readonly offersService: OffersService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleExpireOffers() {
    const count = await this.offersService.expireOldOffers();
    if (count > 0) {
      this.logger.log(`Expired ${count} accepted offers`);
    }
  }
}
