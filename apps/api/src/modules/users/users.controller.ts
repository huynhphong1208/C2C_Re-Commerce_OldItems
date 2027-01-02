import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import type { Request } from 'express';
import { Audit, AuthUser, CurrentUser, Roles } from '../../common';
import { CreateAddressDto } from './dto/address.dto';
import {
  ListAdminUsersQueryDto,
  LockUserDto,
  ReviewKycDto,
  SubmitKycDto,
  UpdateProfileDto,
} from './dto/users-admin.dto';
import { UsersService } from './users.service';

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('users/addresses')
  listAddresses(@CurrentUser('id') userId: number) {
    return this.usersService.listAddresses(userId);
  }

  @Post('users/addresses')
  createAddress(
    @CurrentUser('id') userId: number,
    @Body() dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(userId, dto);
  }

  @Delete('users/addresses/:id')
  deleteAddress(
    @CurrentUser('id') userId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.usersService.deleteAddress(userId, id);
  }

  @Audit('UPDATE_PROFILE')
  @Patch('users/profile')
  updateProfile(
    @CurrentUser('id') userId: number,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(userId, dto);
  }

  @Post('users/kyc')
  submitKyc(
    @CurrentUser('id') userId: number,
    @Body() dto: SubmitKycDto,
    @Req() req: Request,
  ) {
    return this.usersService.submitKyc(userId, dto, req.ip || null);
  }

  @Roles(Role.ADMIN)
  @Get('admin/users')
  listAdminUsers(@Query() query: ListAdminUsersQueryDto) {
    return this.usersService.listAdminUsers(query);
  }

  @Roles(Role.ADMIN)
  @Audit('REVIEW_KYC')
  @Patch('admin/users/:id/kyc')
  reviewKyc(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewKycDto,
  ) {
    return this.usersService.reviewKyc(id, dto);
  }

  @Roles(Role.ADMIN)
  @Audit('TOGGLE_USER_LOCK')
  @Patch('admin/users/:id/lock')
  toggleLock(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: LockUserDto,
  ) {
    return this.usersService.toggleLockUser(id, admin.id, dto);
  }
}

