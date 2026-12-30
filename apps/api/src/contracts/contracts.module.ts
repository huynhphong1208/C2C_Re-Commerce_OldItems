import { Global, Module } from '@nestjs/common';

// Toàn bộ contract thật đã được export @Global() bởi module chủ:
// - VOUCHER_SERVICE: VouchersModule (TV3)
// - GREEN_POINT_SERVICE: GreenPointsModule (TV3)
// - SHIPPING_SERVICE: ShippingModule (TV1)
@Global()
@Module({})
export class ContractsModule {}
