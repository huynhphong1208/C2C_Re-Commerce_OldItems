import { CampaignType } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCampaignDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  slug: string;

  @IsEnum(CampaignType)
  type: CampaignType;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  utmSource: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  utmMedium: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  utmCampaign: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  heroTitle: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  heroImage?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsDateString()
  startsAt: string;

  @IsDateString()
  endsAt: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCampaignDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsEnum(CampaignType)
  type?: CampaignType;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  utmSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  utmMedium?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmCampaign?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  heroTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  heroImage?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BuildUtmLinkDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  path: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  utmSource: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  utmMedium: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  utmCampaign: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmContent?: string;
}

