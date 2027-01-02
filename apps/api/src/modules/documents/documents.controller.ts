import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthUser, CurrentUser, Public } from '../../common';
import { DocumentsService } from './documents.service';

@Controller()
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get('orders/:code/receipt.pdf')
  async downloadReceipt(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Res() res: Response,
  ) {
    const result = await this.documentsService.generateReceiptPdf(
      code,
      user.id,
      user.role,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${result.filename}"`,
    );
    res.setHeader('X-Receipt-Verify-Code', result.verifyCode);
    res.send(result.buffer);
  }

  @Get('orders/:code/handover-qr')
  handoverQr(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
  ) {
    return this.documentsService.getHandoverQr(code, user.id, user.role);
  }

  @Public()
  @Get('verify/:code')
  verifyReceipt(
    @Param('code') code: string,
    @Query('order') orderCode?: string,
  ) {
    return this.documentsService.verifyReceipt(code, orderCode);
  }
}

