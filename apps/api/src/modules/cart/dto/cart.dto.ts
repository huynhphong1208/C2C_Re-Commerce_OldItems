import { IsInt, IsOptional, Min } from 'class-validator';

export class AddCartItemDto {
  @IsInt()
  @Min(1)
  listingId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  offerId?: number;
}

