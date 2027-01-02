import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { DisputesController } from './disputes.controller';
import { DisputesCron } from './disputes.cron';
import { DisputesService } from './disputes.service';

@Module({
  imports: [OrdersModule],
  controllers: [DisputesController],
  providers: [DisputesService, DisputesCron],
  exports: [DisputesService],
})
export class DisputesModule {}
