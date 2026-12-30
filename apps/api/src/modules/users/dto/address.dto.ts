import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAddressDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  receiverName: string;

  @IsString()
  @Matches(/^(0|\+84)[35789]\d{8}$/, {
    message: 'Số điện thoại Việt Nam không hợp lệ',
  })
  phone: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  province: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  ward?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(200)
  street: string;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

