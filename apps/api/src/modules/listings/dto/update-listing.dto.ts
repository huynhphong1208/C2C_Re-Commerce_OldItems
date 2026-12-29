import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ConditionGradeDto, ListingImageInputDto } from './create-listing.dto';

export class UpdateListingDto {
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  description?: string;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsInt()
  brandId?: number;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsString()
  material?: string;

  @IsOptional()
  @IsObject()
  measurements?: Record<string, unknown>;

  @IsOptional()
  @IsEnum(ConditionGradeDto)
  conditionGrade?: ConditionGradeDto;

  @IsOptional()
  @IsString()
  defectNote?: string;

  @IsOptional()
  @IsInt()
  @Min(10000)
  @Max(50000000)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(10000)
  @Max(200000000)
  originalPrice?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(30000)
  weightG?: number;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsString()
  province?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ListingImageInputDto)
  images?: ListingImageInputDto[];
}
