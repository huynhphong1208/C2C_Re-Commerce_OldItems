'use client';

import {
  CheckCircle2,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

interface PaymentView {
  code: string;
  provider: string;
  amount: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  failureReason: string | null;
  orders: Array<{
    code: string;
    total: number;
    status: string;
    seller: { fullName: string };
  }>;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function PaymentResultInner() {
  const searchParams = useSearchParams();
  const [payment, setPayment] = useState<PaymentView | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const vnpTxnRef = searchParams.get('vnp_TxnRef');
  const codeParam = searchParams.get('code') || vnpTxnRef;
  const isMock = searchParams.get('mock') === '1';

  const loadPaymentStatus = async (code: string) => {
    const data = await api.get<PaymentView>(`/payments/${encodeURIComponent(code)}`);
    setPayment(data);
    if (data.status === 'SUCCESS') {
      track(TRACK_EVENTS.PURCHASE, { value: data.amount, provider: data.provider });
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!codeParam) {
        setErrorMsg('Không tìm thấy mã giao dịch thanh toán.');
        setLoading(false);
        return;
      }

      try {
        // Nếu quay về từ VNPay thật, luôn gọi backend verify chữ ký trước (không tin query URL)
        if (vnpTxnRef && searchParams.get('vnp_SecureHash')) {
          const qs = searchParams.toString();
          await api.get(`/payments/vnpay/return?${qs}`, { skipAuthRefresh: true });
        }

        if (!active) return;
        await loadPaymentStatus(codeParam);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof ApiRequestError
            ? err.message
            : 'Không thể xác minh trạng thái giao dịch.',
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [codeParam, vnpTxnRef, searchParams]);

  const handleMockAction = async (success: boolean) => {
    if (!codeParam) return;
    setConfirming(true);
    try {
      await api.post('/payments/mock-confirm', { paymentCode: codeParam, success });
      await loadPaymentStatus(codeParam);
      toast[success ? 'success' : 'info'](
        success
          ? 'Đã mô phỏng thanh toán thành công, tiền đã vào Escrow'
          : 'Đã hủy thanh toán và nhả hàng về ACTIVE',
      );
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Thao tác thất bại');
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="container py-20 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm text-muted-foreground">
          Đang xác thực giao dịch ký quỹ...
        </p>
      </div>
    );
  }

  if (errorMsg || !payment) {
    return (
      <div className="container py-16">
        <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-card">
          <XCircle className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-foreground">
            Không thể xác nhận thanh toán
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {errorMsg || 'Giao dịch không tồn tại.'}
          </p>
          <Button asChild className="mt-6 min-h-[44px] rounded-xl bg-primary text-primary-foreground">
            <Link href="/gio-hang">Quay lại giỏ hàng</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-12 md:py-16">
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-6 shadow-card md:p-8">
        {payment.status === 'SUCCESS' ? (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-primary">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-foreground">
              Thanh toán thành công
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tiền của bạn đang được <strong className="text-escrow">ReLoop Escrow</strong>{' '}
              giữ hộ an toàn cho đến khi bạn xác nhận nhận hàng hài lòng.
            </p>
          </div>
        ) : payment.status === 'PENDING' ? (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-escrow-soft text-escrow">
              <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-foreground">
              Đang chờ xác nhận thanh toán
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Mã giao dịch <strong className="tabular-price">{payment.code}</strong>{' '}
              ({formatVnd(payment.amount)}) đang chờ cổng thanh toán phản hồi.
            </p>
            {isMock && (
              <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-xs text-amber-900">
                <p className="font-semibold">Chế độ Sandbox nội bộ (chưa cấu hình key cổng thanh toán)</p>
                <p className="mt-1">
                  Dùng nút bên dưới để mô phỏng kết quả IPN thành công hoặc thất bại.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    disabled={confirming}
                    onClick={() => void handleMockAction(true)}
                    className="min-h-[40px] flex-1 rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover"
                  >
                    Mô phỏng thành công
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={confirming}
                    onClick={() => void handleMockAction(false)}
                    className="min-h-[40px] flex-1 rounded-lg"
                  >
                    Hủy giao dịch
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center">
            <XCircle className="mx-auto h-12 w-12 text-destructive" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold text-foreground">
              Thanh toán không thành công
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sản phẩm đã được mở khóa trở lại. Lý do: {payment.failureReason || 'Đã hủy'}.
            </p>
          </div>
        )}

        <div className="mt-6 rounded-xl border border-border bg-background/60 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Mã thanh toán</span>
            <span className="font-semibold tabular-price">{payment.code}</span>
          </div>
          <div className="mt-1.5 flex justify-between">
            <span className="text-muted-foreground">Tổng tiền</span>
            <span className="font-bold text-primary tabular-price">
              {formatVnd(payment.amount)}
            </span>
          </div>

          <div className="mt-3 space-y-2 border-t border-border pt-3">
            {payment.orders.map((o) => (
              <div key={o.code} className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {o.code} · {o.seller.fullName}
                </span>
                <span className="tabular-price text-muted-foreground">
                  {formatVnd(o.total)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button asChild variant="outline" className="min-h-[44px] flex-1 rounded-xl">
            <Link href="/">Về trang chủ</Link>
          </Button>
          <Button asChild className="min-h-[44px] flex-1 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover">
            <Link href="/tai-khoan/don-mua">Xem đơn mua</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="container py-20 text-center text-sm text-muted-foreground">
          Đang tải kết quả thanh toán...
        </div>
      }
    >
      <PaymentResultInner />
    </Suspense>
  );
}

