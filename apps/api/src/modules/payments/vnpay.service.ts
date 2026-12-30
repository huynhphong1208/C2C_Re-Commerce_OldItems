import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as qs from 'qs';

export interface VnpayPaymentInput {
  code: string;
  amount: number;
}

function formatVnTimestamp(date: Date): string {
  // VNPay expects GMT+7 YYYYMMDDHHmmss
  const vnDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${vnDate.getUTCFullYear()}` +
    `${pad(vnDate.getUTCMonth() + 1)}` +
    `${pad(vnDate.getUTCDate())}` +
    `${pad(vnDate.getUTCHours())}` +
    `${pad(vnDate.getUTCMinutes())}` +
    `${pad(vnDate.getUTCSeconds())}`
  );
}

function sortAndEncode(obj: Record<string, string>): Record<string, string> {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(obj).sort()) {
    const val = obj[key];
    if (val === undefined || val === null || val === '') continue;
    sorted[key] = encodeURIComponent(String(val)).replace(/%20/g, '+');
  }
  return sorted;
}

@Injectable()
export class VnpayService {
  constructor(private readonly configService: ConfigService) {}

  get isConfigured(): boolean {
    const tmn = this.configService.get<string>('VNP_TMN_CODE')?.trim();
    const secret = this.configService.get<string>('VNP_HASH_SECRET')?.trim();
    return Boolean(tmn && secret);
  }

  private get tmnCode(): string {
    return this.configService.get<string>('VNP_TMN_CODE') || '';
  }

  private get hashSecret(): string {
    return this.configService.get<string>('VNP_HASH_SECRET') || '';
  }

  private get vnpUrl(): string {
    return (
      this.configService.get<string>('VNP_URL') ||
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
    );
  }

  private get returnUrl(): string {
    return (
      this.configService.get<string>('VNP_RETURN_URL') ||
      'http://localhost:3000/thanh-toan/ket-qua'
    );
  }

  createPaymentUrl(payment: VnpayPaymentInput, ipAddr: string): { url: string; mock: boolean } {
    if (!this.isConfigured) {
      const url = `${this.returnUrl}?code=${encodeURIComponent(payment.code)}&provider=VNPAY&mock=1`;
      return { url, mock: true };
    }

    const now = new Date();
    const expire = new Date(now.getTime() + 15 * 60 * 1000);
    const cleanIp = ipAddr === '::1' || !ipAddr ? '127.0.0.1' : ipAddr.replace(/^::ffff:/, '');

    const params = sortAndEncode({
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.tmnCode,
      vnp_Locale: 'vn',
      vnp_CurrCode: 'VND',
      vnp_TxnRef: payment.code,
      vnp_OrderInfo: `Thanh toan ky quy ReLoop ${payment.code}`,
      vnp_OrderType: 'other',
      vnp_Amount: String(Math.round(payment.amount) * 100),
      vnp_ReturnUrl: this.returnUrl,
      vnp_IpAddr: cleanIp,
      vnp_CreateDate: formatVnTimestamp(now),
      vnp_ExpireDate: formatVnTimestamp(expire),
    });

    const signData = qs.stringify(params, { encode: false });
    const secureHash = crypto
      .createHmac('sha512', this.hashSecret)
      .update(Buffer.from(signData, 'utf-8'))
      .digest('hex');

    return {
      url: `${this.vnpUrl}?${signData}&vnp_SecureHash=${secureHash}`,
      mock: false,
    };
  }

  signParams(params: Record<string, string>): string {
    const sorted = sortAndEncode(params);
    const signData = qs.stringify(sorted, { encode: false });
    return crypto
      .createHmac('sha512', this.hashSecret)
      .update(Buffer.from(signData, 'utf-8'))
      .digest('hex');
  }

  verify(query: Record<string, unknown>): boolean {
    if (!this.hashSecret) return false;
    const rawHash = query.vnp_SecureHash;
    if (typeof rawHash !== 'string' || !rawHash) return false;

    const rest: Record<string, string> = {};
    for (const [k, v] of Object.entries(query)) {
      if (k === 'vnp_SecureHash' || k === 'vnp_SecureHashType') continue;
      if (v === undefined || v === null) continue;
      rest[k] = String(v);
    }

    const expected = this.signParams(rest);
    const a = Buffer.from(expected.toLowerCase(), 'utf-8');
    const b = Buffer.from(rawHash.toLowerCase(), 'utf-8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

