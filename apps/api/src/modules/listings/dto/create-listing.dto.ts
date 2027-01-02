import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export enum ConditionGradeDto {
  NEW_TAG = 'NEW_TAG',
  LIKE_NEW = 'LIKE_NEW',
  GOOD = 'GOOD',
  FAIR = 'FAIR',
  UPCYCLED = 'UPCYCLED',
}

export class ListingImageInputDto {
  @IsUrl()
  url!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;

  @IsOptional()
  @IsBoolean()
  isDefect?: boolean;
}

export class CreateListingDto {
  @IsString()
  @MinLength(10)
  @MaxLength(120)
  title!: string;

  @IsString()
  @MinLength(10)
  description!: string;

  @IsInt()
  categoryId!: number;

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

  @IsEnum(ConditionGradeDto)
  conditionGrade!: ConditionGradeDto;

  @IsOptional()
  @IsString()
  defectNote?: string;

  @IsInt()
  @Min(10000)
  @Max(50000000)
  price!: number;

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

  @IsInt()
  @Min(50)
  @Max(30000)
  weightG!: number;

  @IsNumber()
  lat!: number;

  @IsNumber()
  lng!: number;

  @IsString()
  province!: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsArray()
  @ArrayMinSize(3, { message: 'Vui lòng tải tối thiểu 3 ảnh (BR-10)' })
  @ArrayMaxSize(10, { message: 'Tối đa 10 ảnh (BR-10)' })
  @ValidateNested({ each: true })
  @Type(() => ListingImageInputDto)
  images!: ListingImageInputDto[];

  @IsOptional()
  @IsBoolean()
  saveAsDraft?: boolean;
}
