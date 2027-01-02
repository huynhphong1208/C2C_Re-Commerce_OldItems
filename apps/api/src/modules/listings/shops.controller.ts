import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { ListingsService } from './listings.service';

@Controller('shops')
export class ShopsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Public()
  @Get(':username')
  getShop(@Param('username') username: string) {
    return this.listingsService.getShopByUsername(username);
  }
}
