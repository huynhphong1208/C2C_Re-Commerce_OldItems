import { IsNumber, IsString, MinLength } from 'class-validator';

export class CheckinRecycleDto {
  @IsString()
  @MinLength(4)
  qrSecret!: string;

  @IsNumber()
  lat!: number;

  @IsNumber()
  lng!: number;
}
