import { Module } from '@nestjs/common';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { ShopsController } from './shops.controller';

@Module({
  controllers: [ListingsController, ShopsController],
  providers: [ListingsService],
  exports: [ListingsService],
})
export class ListingsModule {}
