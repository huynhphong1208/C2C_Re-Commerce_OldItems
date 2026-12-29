import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, AuthUser, CurrentUser, Public, Roles } from '../../common';
import {
  CreateVoucherDto,
  QuoteVoucherDto,
  UpdateVoucherDto,
} from './dto/voucher.dto';
import { VouchersService } from './vouchers.service';

@Controller()
export class VouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Public()
  @Get('vouchers/available')
  listAvailable(@CurrentUser() user?: AuthUser) {
    return this.vouchersService.listAvailable(user?.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('vouchers/quote')
  quote(@Body() dto: QuoteVoucherDto, @CurrentUser('id') userId: number) {
    return this.vouchersService.quote({
      code: dto.code,
      userId,
      subtotal: dto.subtotal,
      shippingFee: dto.shippingFee ?? 0,
      sellerId: dto.sellerId,
    });
  }

  @Roles(Role.ADMIN)
  @Get('admin/vouchers')
  findAll() {
    return this.vouchersService.findAll();
  }

  @Roles(Role.ADMIN)
  @Audit('CREATE_VOUCHER', 'Voucher')
  @Post('admin/vouchers')
  create(@Body() dto: CreateVoucherDto) {
    return this.vouchersService.create(dto);
  }

  @Roles(Role.ADMIN)
  @Audit('UPDATE_VOUCHER', 'Voucher')
  @Patch('admin/vouchers/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVoucherDto,
  ) {
    return this.vouchersService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Audit('DELETE_VOUCHER', 'Voucher')
  @Delete('admin/vouchers/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.vouchersService.remove(id);
  }
}

