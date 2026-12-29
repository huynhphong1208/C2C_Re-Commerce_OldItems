import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export interface VoucherQuoteInput {
  code: string;
  userId: number;
  subtotal: number;
  shippingFee: number;
  sellerId?: number;
}

export interface VoucherQuoteResult {
  valid: boolean;
  voucherId?: number;
  discount: number;
  reason?: string;
}

// CHỦ: TV3 | NGƯỜI DÙNG: TV1 (checkout)
export interface IVoucherService {
  quote(input: VoucherQuoteInput): Promise<VoucherQuoteResult>;
  consume(
    voucherId: number,
    userId: number,
    paymentId: number,
    discount: number,
    tx: Prisma.TransactionClient,
  ): Promise<void>;
  release(paymentId: number): Promise<void>;
}

export const VOUCHER_SERVICE = Symbol('VOUCHER_SERVICE');

@Injectable()
export class VoucherStubService implements IVoucherService {
  async quote(_input: VoucherQuoteInput): Promise<VoucherQuoteResult> {
    return { valid: false, discount: 0, reason: 'NOT_IMPLEMENTED' };
  }

  async consume(
    _voucherId: number,
    _userId: number,
    _paymentId: number,
    _discount: number,
    _tx: Prisma.TransactionClient,
  ): Promise<void> {
    // Stub no-op — TV3 thay bằng VoucherService thật
  }

  async release(_paymentId: number): Promise<void> {
    // Stub no-op — TV3 thay bằng VoucherService thật
  }
}

