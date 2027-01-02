import { Global, Module } from '@nestjs/common';
import { GREEN_POINT_SERVICE } from '../../contracts/green-points.contract';
import { GreenPointsController } from './green-points.controller';
import { GreenPointsService } from './green-points.service';

@Global()
@Module({
  controllers: [GreenPointsController],
  providers: [
    GreenPointsService,
    { provide: GREEN_POINT_SERVICE, useExisting: GreenPointsService },
  ],
  exports: [GreenPointsService, GREEN_POINT_SERVICE],
})
export class GreenPointsModule {}
