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
import { CreateAddressDto } from './dto/address.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('addresses')
  listAddresses(@CurrentUser('id') userId: number) {
    return this.usersService.listAddresses(userId);
  }

  @Post('addresses')
  createAddress(
    @CurrentUser('id') userId: number,
    @Body() dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(userId, dto);
  }

  @Delete('addresses/:id')
  deleteAddress(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.usersService.deleteAddress(userId, id);
  }
}

