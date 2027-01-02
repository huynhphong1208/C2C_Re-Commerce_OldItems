import { PaymentProvider } from '@prisma/client';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CheckoutQuoteDto {
  @IsInt()
  @Min(1)
  addressId: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  voucherCode?: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  listingIds?: number[];
}

export class CreateCheckoutDto extends CheckoutQuoteDto {
  @IsEnum(PaymentProvider)
  provider: PaymentProvider;

  @IsOptional()
  @IsBoolean()
  acceptedEscrowTerms?: boolean;
}

