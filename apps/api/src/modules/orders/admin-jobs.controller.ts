import { Controller, Post } from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, Roles } from '../../common';
import { OrdersService } from './orders.service';

@Controller('admin/dev')
export class AdminJobsController {
  constructor(private readonly ordersService: OrdersService) {}

  @Roles(Role.ADMIN)
  @Audit('RUN_CRON_JOBS')
  @Post('run-jobs')
  runJobs() {
    return this.ordersService.runScheduledJobsNow();
  }
}

