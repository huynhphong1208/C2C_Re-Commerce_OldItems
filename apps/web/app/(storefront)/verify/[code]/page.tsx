'use client';

import {
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { formatDateTimeVN, formatVnd } from '@/lib/order-types';

interface VerifyResult {
  valid: boolean;
  message: string;
  verifyCode: string;
  checkedAt: string;
  receipt: {
    orderCode: string;
    orderStatus: string;
    orderStatusLabel: string;
    escrowStatus: string | null;
    escrowStatusLabel: string | null;
    amountHeld: number;
    refundedAmount: number;
    subtotal: number;
    shippingFee: number;
    protectionFee: number;
    discount: number;
    total: number;
    provider: string;
    paidAt: string;
    buyerName: string;
    sellerName: string;
    itemCount: number;
  } | null;
}

export default function VerifyReceiptPage() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const code = params?.code || '';
  const orderHint = searchParams.get('order') || '';

  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [lookupCode, setLookupCode] = useState(code);

  useEffect(() => {
    let active = true;
    setLookupCode(code);
    (async () => {
      setLoading(true);
      try {
        const qs = orderHint ? `?order=${encodeURIComponent(orderHint)}` : '';
        const data = await api.get<VerifyResult>(
          `/verify/${encodeURIComponent(code)}${qs}`,
          { skipAuthRefresh: true },
        );
        if (active) setResult(data);
      } catch {
        if (active) {
          setResult({
            valid: false,
            message: 'Không thể kết nối máy chủ xác thực lúc này.',
            verifyCode: code,
            checkedAt: new Date().toISOString(),
            receipt: null,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [code, orderHint]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="container py-12 md:py-16">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-escrow-soft text-escrow">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground">
            Xác thực Biên lai Ký quỹ ReLoop
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Kiểm tra tính toàn vẹn của chứng từ Escrow bằng chữ ký HMAC-SHA256.
          </p>
        </div>

        {loading ? (
          <div className="rounded-xl border border-border bg-card py-14 text-center">
            <Loader2
              className="mx-auto h-6 w-6 animate-spin text-primary"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Đang đối chiếu mã xác thực...
            </p>
          </div>
        ) : result?.valid && result.receipt ? (
          <div className="overflow-hidden rounded-xl border border-primary/30 bg-card shadow-card">
            <div className="border-b border-primary/20 bg-accent/60 p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-6 w-6 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-base font-bold text-foreground">
                    Chứng từ hợp lệ
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {result.message}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 p-5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background p-3">
                <span className="text-xs text-muted-foreground">Mã xác thực</span>
                <span className="font-mono text-sm font-bold text-primary">
                  {result.verifyCode}
                </span>
              </div>

              <dl className="space-y-2.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Mã đơn hàng</dt>
                  <dd className="font-semibold tabular-price">
                    {result.receipt.orderCode}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Trạng thái đơn</dt>
                  <dd className="font-medium text-foreground">
                    {result.receipt.orderStatusLabel}
                  </dd>
                </div>
                {result.receipt.escrowStatusLabel && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Trạng thái ký quỹ</dt>
                    <dd className="font-medium text-escrow">
                      {result.receipt.escrowStatusLabel}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Người mua</dt>
                  <dd className="font-medium">{result.receipt.buyerName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Người bán</dt>
                  <dd className="font-medium">{result.receipt.sellerName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Số lượng sản phẩm</dt>
                  <dd className="font-medium tabular-price">
                    {result.receipt.itemCount}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Ngày thanh toán</dt>
                  <dd className="font-medium tabular-price">
                    {formatDateTimeVN(result.receipt.paidAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-border pt-2.5 text-base font-bold">
                  <dt>Tổng giá trị giao dịch</dt>
                  <dd className="text-primary tabular-price">
                    {formatVnd(result.receipt.total)}
                  </dd>
                </div>
                {result.receipt.refundedAmount > 0 && (
                  <div className="flex justify-between gap-2 text-xs text-red-700">
                    <dt>Đã hoàn tiền</dt>
                    <dd className="font-semibold tabular-price">
                      {formatVnd(result.receipt.refundedAmount)}
                    </dd>
                  </div>
                )}
              </dl>

              <p className="border-t border-border pt-3 text-[11px] text-muted-foreground">
                Lưu ý: Thông tin cá nhân nhạy cảm (SĐT, địa chỉ cụ thể) được ẩn trên trang xác thực công khai để bảo vệ quyền riêng tư.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <XCircle
              className="mx-auto h-10 w-10 text-destructive"
              aria-hidden="true"
            />
            <p className="mt-3 text-base font-bold text-red-900">
              Chứng từ không hợp lệ
            </p>
            <p className="mt-1 text-xs text-red-800">
              {result?.message || 'Không tìm thấy biên lai tương ứng với mã này.'}
            </p>
            <p className="mt-2 font-mono text-xs text-red-700">
              Mã đã tra cứu: {code.toUpperCase()}
            </p>
          </div>
        )}

        <form
          onSubmit={handleLookup}
          className="rounded-xl border border-border bg-card p-4"
        >
          <p className="text-xs font-medium text-muted-foreground">
            Tra cứu mã xác thực khác
          </p>
          <div className="mt-2 flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="Nhập mã 16 ký tự..."
                className="min-h-[44px] pl-9 font-mono uppercase"
                aria-label="Mã xác thực biên lai"
              />
            </div>
            <Button type="submit" className="min-h-[44px] shrink-0">
              Kiểm tra
            </Button>
          </div>
        </form>

        <div className="text-center">
          <Link
            href="/"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Quay về trang chủ ReLoop
          </Link>
        </div>
      </div>
    </div>
  );
}

