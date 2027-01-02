import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';
import { RecommendService } from './recommend.service';

class PriceSuggestDto {
  @Type(() => Number)
  @IsInt()
  categoryId!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  brandId?: number;

  @IsString()
  conditionGrade!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  originalPrice?: number;
}

@Controller()
export class RecommendController {
  constructor(private readonly recommendService: RecommendService) {}

  @Public()
  @Get('listings/:id/similar')
  similar(
    @Param('id', ParseIntPipe) id: number,
    @Query('limit') limit?: string,
  ) {
    return this.recommendService.getSimilar(id, Math.min(12, Number(limit) || 8));
  }

  @Public()
  @Get('listings/:id/also-viewed')
  alsoViewed(
    @Param('id', ParseIntPipe) id: number,
    @Query('limit') limit?: string,
  ) {
    return this.recommendService.getAlsoViewed(id, Math.min(12, Number(limit) || 8));
  }

  @Public()
  @Get('recommend/for-you')
  forYou(
    @CurrentUser('id') userId?: number,
    @Query('limit') limit?: string,
  ) {
    return this.recommendService.getForYou(userId, Math.min(12, Number(limit) || 8));
  }

  @Public()
  @SkipCsrf()
  @Post('recommend/price')
  suggestPrice(@Body() dto: PriceSuggestDto) {
    return this.recommendService.suggestPrice(dto);
  }
}
