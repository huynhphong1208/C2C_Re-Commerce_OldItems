import { Global, Module } from '@nestjs/common';
import { GREEN_POINT_SERVICE, GreenPointStubService } from './green-points.contract';
import { SHIPPING_SERVICE, ShippingStubService } from './shipping.contract';
import { VOUCHER_SERVICE, VoucherStubService } from './voucher.contract';

@Global()
@Module({
  providers: [
    { provide: VOUCHER_SERVICE, useClass: VoucherStubService },
    { provide: GREEN_POINT_SERVICE, useClass: GreenPointStubService },
    { provide: SHIPPING_SERVICE, useClass: ShippingStubService },
  ],
  exports: [VOUCHER_SERVICE, GREEN_POINT_SERVICE, SHIPPING_SERVICE],
})
export class ContractsModule {}

