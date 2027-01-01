import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CheckinRecycleDto } from './dto/checkin-recycle.dto';
import { RecycleService } from './recycle.service';

@Controller('recycle-points')
export class RecycleController {
  constructor(private readonly recycleService: RecycleService) {}

  @Public()
  @Get()
  list(@Query('lat') lat?: string, @Query('lng') lng?: string) {
    const la = lat !== undefined ? Number(lat) : undefined;
    const ln = lng !== undefined ? Number(lng) : undefined;
    return this.recycleService.listPoints(la, ln);
  }

  @Post(':id/checkin')
  checkin(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CheckinRecycleDto,
  ) {
    return this.recycleService.checkin(userId, id, dto);
  }
}
