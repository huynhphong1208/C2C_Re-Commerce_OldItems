import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AuthUser, CurrentUser, Public, SkipCsrf } from '../../common';
import { PaymentsService } from './payments.service';
import { PayosService } from './payos.service';
import { VnpayService } from './vnpay.service';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly vnpayService: VnpayService,
    private readonly payosService: PayosService,
    private readonly configService: ConfigService,
  ) {}

  // VNPay yêu cầu trả về nguyên JSON { RspCode, Message } không bọc { data }
  @Public()
  @SkipCsrf()
  @Get('vnpay/ipn')
  async vnpayIpn(@Query() query: Record<string, string>, @Res() res: Response) {
    const sigValid = this.vnpayService.verify(query);
    if (!sigValid) {
      return res.status(200).json({ RspCode: '97', Message: 'Invalid signature' });
    }

    const paymentCode = query.vnp_TxnRef;
    const responseCode = query.vnp_ResponseCode;
    const amountRaw = Number(query.vnp_Amount);
    const paidAmount = Number.isFinite(amountRaw) ? Math.round(amountRaw / 100) : -1;

    if (!paymentCode) {
      return res.status(200).json({ RspCode: '01', Message: 'Order not found' });
    }

    if (responseCode === '00') {
      const result = await this.paymentsService.processPaymentSuccess({
        paymentCode,
        providerTxnId: query.vnp_TransactionNo || undefined,
        paidAmount,
        rawPayload: query,
        signatureValid: true,
      });
      return res.status(200).json({ RspCode: result.rspCode, Message: result.message });
    }

    await this.paymentsService.failPayment(
      paymentCode,
      `VNPAY_${responseCode || 'FAILED'}`,
      query,
    );
    return res.status(200).json({ RspCode: '00', Message: 'Confirm Failure Recorded' });
  }

  // Return URL: verify chữ ký; ở dev/sandbox localhost gọi cùng processor (vì VNPay không gọi IPN về localhost)
  @Public()
  @SkipCsrf()
  @Get('vnpay/return')
  async vnpayReturn(@Query() query: Record<string, string>) {
    const paymentCode = query.vnp_TxnRef;
    if (!paymentCode) {
      throw new BadRequestException({
        code: 'MISSING_TXN_REF',
        message: 'Thiếu mã giao dịch vnp_TxnRef',
      });
    }

    const sigValid = this.vnpayService.verify(query);
    if (!sigValid) {
      return {
        verified: false,
        paymentCode,
        rspCode: '97',
        message: 'Chữ ký thanh toán không hợp lệ',
      };
    }

    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    const responseCode = query.vnp_ResponseCode;
    const paidAmount = Math.round(Number(query.vnp_Amount) / 100);

    if (!isProd) {
      if (responseCode === '00') {
        const result = await this.paymentsService.processPaymentSuccess({
          paymentCode,
          providerTxnId: query.vnp_TransactionNo || undefined,
          paidAmount,
          rawPayload: query,
          signatureValid: true,
        });
        return { verified: true, paymentCode, ...result };
      }
      await this.paymentsService.failPayment(
        paymentCode,
        `VNPAY_${responseCode || 'FAILED'}`,
        query,
      );
      return { verified: true, paymentCode, rspCode: responseCode, message: 'Thanh toán không thành công' };
    }

    return {
      verified: true,
      paymentCode,
      rspCode: responseCode,
      message: 'Đang đồng bộ trạng thái từ IPN',
    };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('payos/webhook')
  async payosWebhook(@Body() payload: Record<string, any>) {
    const valid = this.payosService.verifyWebhook(payload);
    if (!valid) {
      return { error: -1, message: 'Invalid signature' };
    }

    const data = payload.data || {};
    const paymentCode =
      typeof data.description === 'string'
        ? data.description.match(/PAY\d+[A-Z0-9]*/)?.[0]
        : undefined;

    if (!paymentCode) {
      return { error: 0, message: 'Ignored (no paymentCode)' };
    }

    if (payload.code === '00' || data.code === '00') {
      await this.paymentsService.processPaymentSuccess({
        paymentCode,
        providerTxnId: data.reference ? String(data.reference) : undefined,
        paidAmount: Number(data.amount),
        rawPayload: payload,
        signatureValid: true,
      });
    } else {
      await this.paymentsService.failPayment(paymentCode, 'PAYOS_FAILED', payload);
    }

    return { error: 0, message: 'Ok' };
  }

  // CHỈ cho phép môi trường dev khi chưa gắn key VNPay/PayOS sandbox thật
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('mock-confirm')
  async mockConfirm(
    @Body() body: { paymentCode: string; success?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    if (this.configService.get<string>('NODE_ENV') === 'production') {
      throw new BadRequestException({
        code: 'DISABLED_IN_PROD',
        message: 'Không cho phép xác nhận mô phỏng trên môi trường production',
      });
    }

    const payment = await this.paymentsService.getPaymentForBuyer(
      body.paymentCode,
      user.id,
      user.role,
    );

    if (body.success === false) {
      await this.paymentsService.failPayment(payment.code, 'MOCK_USER_CANCELLED');
      return { paymentCode: payment.code, status: 'FAILED' };
    }

    const res = await this.paymentsService.processPaymentSuccess({
      paymentCode: payment.code,
      providerTxnId: `MOCK-${Date.now()}`,
      paidAmount: payment.amount,
      rawPayload: { mock: true },
      signatureValid: true,
    });
    return { paymentCode: payment.code, ...res };
  }

  @Get(':code')
  getPayment(
    @Param('code') code: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.getPaymentForBuyer(code, user.id, user.role);
  }
}

