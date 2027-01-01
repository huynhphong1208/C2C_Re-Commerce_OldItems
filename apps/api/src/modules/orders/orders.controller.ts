import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common';
import {
  CancelOrderDto,
  ListOrdersQueryDto,
  RejectOrderDto,
  ShipOrderDto,
} from './dto/orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListOrdersQueryDto,
  ) {
    return this.ordersService.listOrders(user.id, query);
  }

  // Đặt route tĩnh handover trước :code để tránh bị :code nuốt
  @Post('handover/:token')
  confirmHandover(
    @CurrentUser() user: AuthUser,
    @Param('token') token: string,
  ) {
    return this.ordersService.confirmHandoverByToken(token, user.id);
  }

  @Get(':code')
  getOne(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ) {
    return this.ordersService.getOrderByCode(code, user.id, user.role);
  }

  @Post(':code/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.ordersService.cancelByBuyer(code, user.id, dto.reason);
  }

  @Post(':code/confirm-received')
  confirmReceived(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ) {
    return this.ordersService.confirmReceivedByBuyer(code, user.id);
  }

  @Post(':code/ship')
  ship(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: ShipOrderDto,
  ) {
    return this.ordersService.shipBySeller(code, user.id, dto);
  }

  @Post(':code/reject')
  reject(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: RejectOrderDto,
  ) {
    return this.ordersService.rejectBySeller(code, user.id, dto.reason);
  }
}

