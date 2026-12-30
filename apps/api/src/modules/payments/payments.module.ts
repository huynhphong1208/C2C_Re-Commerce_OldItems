import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PayosService } from './payos.service';
import { VnpayService } from './vnpay.service';

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, VnpayService, PayosService],
  exports: [PaymentsService, VnpayService, PayosService],
})
export class PaymentsModule {}
