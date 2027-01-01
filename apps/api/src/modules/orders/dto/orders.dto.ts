import { OrderStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListOrdersQueryDto {
  @IsIn(['buyer', 'seller'])
  role!: 'buyer' | 'seller';

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 15;
}

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class RejectOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ShipOrderDto {
  @IsIn(['GHN_MOCK', 'GHTK_MOCK', 'MEETUP'])
  carrier!: 'GHN_MOCK' | 'GHTK_MOCK' | 'MEETUP';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  trackingCode?: string;
}

