import { Module } from '@nestjs/common';
import { OffersController } from './offers.controller';
import { OffersCron } from './offers.cron';
import { OffersService } from './offers.service';

@Module({
  controllers: [OffersController],
  providers: [OffersService, OffersCron],
  exports: [OffersService],
})
export class OffersModule {}
