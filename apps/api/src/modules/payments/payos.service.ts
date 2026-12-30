import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface PayosPaymentInput {
  code: string;
  amount: number;
  orderCodeInt: number;
  description: string;
}

@Injectable()
export class PayosService {
  constructor(private readonly configService: ConfigService) {}

  get isConfigured(): boolean {
    const cid = this.configService.get<string>('PAYOS_CLIENT_ID')?.trim();
    const key = this.configService.get<string>('PAYOS_API_KEY')?.trim();
    const checksum = this.configService.get<string>('PAYOS_CHECKSUM_KEY')?.trim();
    return Boolean(cid && key && checksum);
  }

  private get checksumKey(): string {
    return this.configService.get<string>('PAYOS_CHECKSUM_KEY') || '';
  }

  private get returnUrl(): string {
    return (
      this.configService.get<string>('VNP_RETURN_URL') ||
      'http://localhost:3000/thanh-toan/ket-qua'
    );
  }

  async createPaymentLink(input: PayosPaymentInput): Promise<{
    checkoutUrl: string;
    qrCode: string;
    mock: boolean;
  }> {
    if (!this.isConfigured) {
      const checkoutUrl = `${this.returnUrl}?code=${encodeURIComponent(input.code)}&provider=PAYOS&mock=1`;
      const qrCode = `VIETQR|RELOOP|${input.code}|${input.amount}|ESCROW`;
      return { checkoutUrl, qrCode, mock: true };
    }

    const cancelUrl = `${this.returnUrl}?code=${encodeURIComponent(input.code)}&provider=PAYOS&cancelled=1`;
    const returnUrl = `${this.returnUrl}?code=${encodeURIComponent(input.code)}&provider=PAYOS`;
    const description = input.description.slice(0, 25);

    const signStr = `amount=${input.amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${input.orderCodeInt}&returnUrl=${returnUrl}`;
    const signature = crypto
      .createHmac('sha256', this.checksumKey)
      .update(signStr)
      .digest('hex');

    const res = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': this.configService.get<string>('PAYOS_CLIENT_ID') || '',
        'x-api-key': this.configService.get<string>('PAYOS_API_KEY') || '',
      },
      body: JSON.stringify({
        orderCode: input.orderCodeInt,
        amount: input.amount,
        description,
        cancelUrl,
        returnUrl,
        signature,
      }),
    });

    const json = (await res.json()) as any;
    if (!res.ok || json?.code !== '00' || !json?.data) {
      const checkoutUrl = `${this.returnUrl}?code=${encodeURIComponent(input.code)}&provider=PAYOS&mock=1`;
      return {
        checkoutUrl,
        qrCode: `VIETQR|RELOOP|${input.code}|${input.amount}|ESCROW`,
        mock: true,
      };
    }

    return {
      checkoutUrl: json.data.checkoutUrl,
      qrCode: json.data.qrCode,
      mock: false,
    };
  }

  verifyWebhook(payload: Record<string, any>): boolean {
    if (!this.checksumKey || !payload?.data || typeof payload?.signature !== 'string') {
      return false;
    }

    const data = payload.data as Record<string, unknown>;
    const sortedEntries = Object.keys(data)
      .sort()
      .map((key) => {
        const val = data[key];
        const formatted =
          val === null || val === undefined || val === 'null' || val === 'undefined'
            ? ''
            : typeof val === 'object'
              ? JSON.stringify(val)
              : String(val);
        return `${key}=${formatted}`;
      })
      .join('&');

    const expected = crypto
      .createHmac('sha256', this.checksumKey)
      .update(sortedEntries)
      .digest('hex');

    const a = Buffer.from(expected.toLowerCase(), 'utf-8');
    const b = Buffer.from(payload.signature.toLowerCase(), 'utf-8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

