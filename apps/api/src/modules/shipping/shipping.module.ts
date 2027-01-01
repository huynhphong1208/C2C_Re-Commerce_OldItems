import { Global, Module } from '@nestjs/common';
import { SHIPPING_SERVICE } from '../../contracts/shipping.contract';
import { OrdersModule } from '../orders/orders.module';
import { ShippingController } from './shipping.controller';
import { ShippingService } from './shipping.service';

@Global()
@Module({
  imports: [OrdersModule],
  controllers: [ShippingController],
  providers: [
    ShippingService,
    { provide: SHIPPING_SERVICE, useExisting: ShippingService },
  ],
  exports: [ShippingService, SHIPPING_SERVICE],
})
export class ShippingModule {}
