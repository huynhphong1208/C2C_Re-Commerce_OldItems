import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class MockShippingWebhookDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  trackingCode!: string;

  @IsIn(['DELIVERED'])
  status!: 'DELIVERED';
}

