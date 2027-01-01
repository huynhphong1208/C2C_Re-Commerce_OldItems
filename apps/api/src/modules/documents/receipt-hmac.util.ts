import * as crypto from 'crypto';

function getReceiptSecret(): string {
  return process.env.RECEIPT_HMAC_SECRET || 'change-me-receipt-hmac-secret';
}

export function computeReceiptVerifyCode(
  orderCode: string,
  total: number,
  paidAt: Date,
): string {
  return crypto
    .createHmac('sha256', getReceiptSecret())
    .update(`${orderCode}|${total}|${paidAt.toISOString()}`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
}

export function safeEqualCode(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toUpperCase(), 'utf-8');
  const bufB = Buffer.from(b.trim().toUpperCase(), 'utf-8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

