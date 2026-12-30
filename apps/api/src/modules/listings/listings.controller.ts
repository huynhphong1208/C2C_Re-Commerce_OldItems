import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CreateListingDto } from './dto/create-listing.dto';
import { QueryListingsDto } from './dto/query-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ListingsService } from './listings.service';

@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Public()
  @Get()
  findPublic(@Query() query: QueryListingsDto) {
    return this.listingsService.findPublic(query);
  }

  @Get('mine')
  findMine(
    @CurrentUser('id') userId: number,
    @Query('status') status?: string,
  ) {
    return this.listingsService.findMine(userId, status);
  }

  @Public()
  @Get(':slug')
  findBySlug(@Param('slug') slug: string, @Req() req: Request) {
    const viewerKey =
      (req.cookies?.rl_sid as string | undefined) ||
      req.ip ||
      req.headers['user-agent']?.slice(0, 60) ||
      'anon';
    return this.listingsService.findBySlug(slug, viewerKey);
  }

  @Post()
  create(
    @CurrentUser('id') userId: number,
    @Body() dto: CreateListingDto,
  ) {
    return this.listingsService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateListingDto,
  ) {
    return this.listingsService.update(userId, id, dto);
  }

  @Delete(':id')
  hide(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.listingsService.hide(userId, id);
  }
}
