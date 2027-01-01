import { Module } from '@nestjs/common';
import { AdminJobsController } from './admin-jobs.controller';
import { OrderStateMachine } from './order-state-machine';
import { OrdersController } from './orders.controller';
import { OrdersCron } from './orders.cron';
import { OrdersService } from './orders.service';

@Module({
  controllers: [OrdersController, AdminJobsController],
  providers: [OrdersService, OrderStateMachine, OrdersCron],
  exports: [OrdersService, OrderStateMachine],
})
export class OrdersModule {}
