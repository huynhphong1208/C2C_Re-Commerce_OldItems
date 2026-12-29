import { Controller, Get, Post } from '@nestjs/common';
import { Audit, CurrentUser } from '../../common';
import { GreenPointsService } from './green-points.service';

@Controller('green-points')
export class GreenPointsController {
  constructor(private readonly greenPointsService: GreenPointsService) {}

  @Get('me')
  getMySummary(@CurrentUser('id') userId: number) {
    return this.greenPointsService.getMySummary(userId);
  }

  @Audit('REDEEM_GREEN_POINTS', 'Voucher')
  @Post('redeem')
  redeem(@CurrentUser('id') userId: number) {
    return this.greenPointsService.redeem(userId);
  }
}

