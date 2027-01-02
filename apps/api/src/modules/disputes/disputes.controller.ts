import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, AuthUser, CurrentUser, Roles } from '../../common';
import { DisputesService } from './disputes.service';
import {
  CreateDisputeDto,
  ListAdminDisputesQueryDto,
  ResolveDisputeDto,
  RespondDisputeDto,
} from './dto/disputes.dto';

@Controller()
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Post('disputes')
  openDispute(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateDisputeDto,
  ) {
    return this.disputesService.openDispute(user.id, dto);
  }

  @Post('disputes/:id/respond')
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespondDisputeDto,
  ) {
    return this.disputesService.respondBySeller(id, user.id, dto);
  }

  @Roles(Role.ADMIN)
  @Get('admin/disputes')
  listAdmin(@Query() query: ListAdminDisputesQueryDto) {
    return this.disputesService.listAdminDisputes(query);
  }

  @Roles(Role.ADMIN)
  @Get('admin/disputes/:id')
  getAdminDetail(@Param('id', ParseIntPipe) id: number) {
    return this.disputesService.getAdminDisputeDetail(id);
  }

  @Roles(Role.ADMIN)
  @Audit('RESOLVE_DISPUTE')
  @Post('admin/disputes/:id/resolve')
  resolveAdmin(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.disputesService.resolveByAdmin(id, user.id, dto);
  }

  @Roles(Role.ADMIN)
  @Audit('RUN_DISPUTE_CRON')
  @Post('admin/dev/run-dispute-jobs')
  async runDisputeJobs() {
    const autoResolved =
      await this.disputesService.autoResolveExpiredSellerDeadlines();
    return { autoResolved };
  }
}

