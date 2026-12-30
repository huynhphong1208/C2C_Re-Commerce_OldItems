import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { RejectListingDto } from './dto/reject-listing.dto';
import { ModerationService } from './moderation.service';

@Roles(Role.MODERATOR, Role.ADMIN)
@Controller('admin/listings')
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get()
  listQueue(
    @Query('status') status = 'PENDING_REVIEW',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const p = Math.max(1, Number(page) || 1);
    const ps = Math.min(100, Math.max(1, Number(pageSize) || 20));
    return this.moderationService.listQueue(status, p, ps);
  }

  @Patch(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.moderationService.approve(id);
  }

  @Patch(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectListingDto,
  ) {
    return this.moderationService.reject(id, dto.reason);
  }
}
