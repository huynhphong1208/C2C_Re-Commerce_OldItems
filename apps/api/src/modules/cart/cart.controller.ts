import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../../common';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/cart.dto';

@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@CurrentUser('id') userId: number) {
    return this.cartService.getCart(userId);
  }

  @Post()
  addItem(@CurrentUser('id') userId: number, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(userId, dto);
  }

  @Delete(':listingId')
  removeItem(
    @CurrentUser('id') userId: number,
    @Param('listingId', ParseIntPipe) listingId: number,
  ) {
    return this.cartService.removeItem(userId, listingId);
  }
}

