import { Global, Module } from '@nestjs/common';
import { SHIPPING_SERVICE, ShippingStubService } from './shipping.contract';

// VOUCHER_SERVICE được cung cấp bởi VouchersModule (@Global) của TV3
// GREEN_POINT_SERVICE được cung cấp bởi GreenPointsModule (@Global) của TV3
@Global()
@Module({
  providers: [{ provide: SHIPPING_SERVICE, useClass: ShippingStubService }],
  exports: [SHIPPING_SERVICE],
})
export class ContractsModule {}
