import { IsString, MaxLength, MinLength } from 'class-validator';

export class RejectListingDto {
  @IsString()
  @MinLength(5, { message: 'Vui lòng nhập lý do từ chối (tối thiểu 5 ký tự)' })
  @MaxLength(300)
  reason!: string;
}
