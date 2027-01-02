import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, AuthUser, CurrentUser, Roles } from '../../common';
import {
  CreateWithdrawalDto,
  ListWithdrawalsQueryDto,
  ReviewWithdrawalDto,
} from './dto/wallet.dto';
import { WalletService } from './wallet.service';

@Controller()
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('wallet')
  getMyWallet(@CurrentUser() user: AuthUser) {
    return this.walletService.getMyWallet(user.id);
  }

  @Audit('REQUEST_WITHDRAWAL')
  @Post('wallet/withdraw')
  requestWithdrawal(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateWithdrawalDto,
  ) {
    return this.walletService.requestWithdrawal(user.id, dto);
  }

  @Roles(Role.ADMIN)
  @Get('admin/withdrawals')
  listAdminWithdrawals(@Query() query: ListWithdrawalsQueryDto) {
    return this.walletService.listAdminWithdrawals(query);
  }

  @Roles(Role.ADMIN)
  @Audit('REVIEW_WITHDRAWAL')
  @Patch('admin/withdrawals/:id')
  reviewWithdrawal(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewWithdrawalDto,
  ) {
    return this.walletService.reviewWithdrawal(id, user.id, dto);
  }
}

