import { Global, Module } from '@nestjs/common';
import { VOUCHER_SERVICE } from '../../contracts/voucher.contract';
import { VouchersController } from './vouchers.controller';
import { VouchersService } from './vouchers.service';

@Global()
@Module({
  controllers: [VouchersController],
  providers: [
    VouchersService,
    { provide: VOUCHER_SERVICE, useExisting: VouchersService },
  ],
  exports: [VouchersService, VOUCHER_SERVICE],
})
export class VouchersModule {}
