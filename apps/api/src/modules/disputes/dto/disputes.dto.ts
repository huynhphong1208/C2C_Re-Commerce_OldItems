import { DisputeReason, DisputeStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class EvidenceItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  url!: string;

  @IsIn(['IMAGE', 'VIDEO'])
  type!: 'IMAGE' | 'VIDEO';
}

export class CreateDisputeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  orderCode!: string;

  @IsEnum(DisputeReason)
  reason!: DisputeReason;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Cần đính kèm ít nhất 1 ảnh hoặc video bằng chứng' })
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => EvidenceItemDto)
  evidences!: EvidenceItemDto[];
}

export class RespondDisputeDto {
  @IsIn(['ACCEPT_REFUND', 'PROPOSE_PARTIAL', 'REJECT'])
  action!: 'ACCEPT_REFUND' | 'PROPOSE_PARTIAL' | 'REJECT';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  amount?: number;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => EvidenceItemDto)
  evidences?: EvidenceItemDto[];
}

export class ResolveDisputeDto {
  @IsIn(['REFUND', 'PARTIAL', 'REJECT'])
  result!: 'REFUND' | 'PARTIAL' | 'REJECT';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  refundAmount?: number;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  resolution!: string;
}

export class ListAdminDisputesQueryDto {
  @IsOptional()
  @IsEnum(DisputeStatus)
  status?: DisputeStatus;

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

