import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class TrackEventItemDto {
  @IsString()
  @MaxLength(64)
  name: string;

  @IsString()
  @MaxLength(1000)
  pageUrl: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  referrer?: string;

  @IsOptional()
  @IsInt()
  listingId?: number;

  @IsOptional()
  @IsInt()
  orderId?: number;

  @IsOptional()
  @IsInt()
  value?: number;

  @IsOptional()
  @IsObject()
  props?: Record<string, unknown>;
}

