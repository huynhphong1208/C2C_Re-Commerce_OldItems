import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OffersService } from './offers.service';

class CreateOfferDto {
  @Type(() => Number)
  @IsInt()
  listingId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  amount!: number;
}

class RespondOfferDto {
  @IsIn(['ACCEPT', 'REJECT', 'COUNTER'])
  action!: 'ACCEPT' | 'REJECT' | 'COUNTER';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  counterAmount?: number;
}

@Controller('offers')
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Post()
  create(
    @CurrentUser('id') buyerId: number,
    @Body() dto: CreateOfferDto,
  ) {
    return this.offersService.createOffer(buyerId, dto.listingId, dto.amount);
  }

  @Patch(':id')
  respond(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespondOfferDto,
  ) {
    return this.offersService.respondOffer(
      userId,
      id,
      dto.action,
      dto.counterAmount,
    );
  }
}
