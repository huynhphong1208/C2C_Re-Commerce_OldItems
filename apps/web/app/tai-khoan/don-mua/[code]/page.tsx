'use client';

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Package,
  QrCode,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EscrowBadge } from '@/components/order/EscrowBadge';
import { EscrowStepper } from '@/components/order/EscrowStepper';
import { OrderCountdown } from '@/components/order/OrderCountdown';
import { OrderStatusBadge } from '@/components/order/OrderStatusBadge';
import { ReviewForm } from '@/components/reviews/ReviewForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiRequestError } from '@/lib/api';
import {
  formatAddressSnapshot,
  formatDateTimeVN,
  formatVnd,
  type OrderDetailView,
} from '@/lib/order-types';

const CARRIER_LABELS: Record<string, string> = {
  GHN_MOCK: 'Giao Hàng Nhanh (Mô phỏng)',
  GHTK_MOCK: 'Giao Hàng Tiết Kiệm (Mô phỏng)',
  MEETUP: 'Gặp trực tiếp / Tự bàn giao',
};

export default function BuyerOrderDetailPage() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const code = params?.code;

  const [order, setOrder] = useState<OrderDetailView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disputeNoticeOpen, setDisputeNoticeOpen] = useState(false);
  const [handoverToken, setHandoverToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<OrderDetailView>(
        `/orders/${encodeURIComponent(code)}`,
      );
      setOrder(data);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể tải chi tiết đơn hàng.',
      );
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const token = searchParams.get('handover');
    if (token) {
      setHandoverToken(token);
    }
  }, [searchParams]);

  const handleCancelOrder = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${encodeURIComponent(order.code)}/cancel`, {
        reason: cancelReason.trim() || undefined,
      });
      toast.success('Đã hủy đơn và hoàn tiền 100% về ví ReLoop.');
      setCancelOpen(false);
      setCancelReason('');
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Hủy đơn thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverToken.trim()) {
      toast.error('Vui lòng nhập hoặc quét mã bàn giao QR');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/orders/handover/${encodeURIComponent(handoverToken.trim())}`);
      toast.success('Đã xác nhận nhận bàn giao. Bạn có 72 giờ để kiểm hàng.');
      setHandoverToken('');
      await loadOrder();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Xác nhận bàn giao thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReceived = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${encodeURIComponent(order.code)}/confirm-received`);
      toast.success('Đã xác nhận hài lòng và giải ngân tiền cho người bán.');
      setConfirmOpen(false);
      await loadOrder();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Xác nhận thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm text-muted-foreground">Đang tải thông tin đơn hàng...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <p className="text-sm font-medium text-destructive">
          {error || 'Không tìm thấy đơn hàng.'}
        </p>
        <Button asChild variant="outline" className="mt-4 min-h-[44px]">
          <Link href="/tai-khoan/don-mua">Quay lại danh sách đơn mua</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-1.5">
          <Link
            href="/tai-khoan/don-mua"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Quay lại Đơn mua
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-foreground tabular-price">
              {order.code}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Đặt lúc {formatDateTimeVN(order.createdAt)} · Người bán:{' '}
            <Link
              href={`/shop/${order.seller.username}`}
              className="font-medium text-foreground underline-offset-2 hover:underline"
            >
              {order.seller.fullName}
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {order.payment.paidAt && order.status !== 'CANCELLED' && (
            <Button asChild variant="outline" className="min-h-[44px]">
              <a
                href={`/api/v1/orders/${encodeURIComponent(order.code)}/receipt.pdf`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                Tải biên lai PDF
              </a>
            </Button>
          )}
          {order.verifyCode && (
            <Button asChild variant="outline" className="min-h-[44px]">
              <Link href={`/verify/${order.verifyCode}?order=${order.code}`}>
                <ShieldCheck className="mr-2 h-4 w-4 text-escrow" aria-hidden="true" />
                Xác thực QR
              </Link>
            </Button>
          )}
        </div>
      </div>

      <EscrowStepper status={order.status} />

      {order.status === 'PAID_HELD' && order.shipDeadline && (
        <OrderCountdown
          deadline={order.shipDeadline}
          label="Hạn người bán gửi hàng (quá hạn sẽ tự hủy & hoàn 100%)"
        />
      )}

      {order.status === 'DELIVERED' && order.inspectionDeadline && (
        <OrderCountdown
          deadline={order.inspectionDeadline}
          label="Thời gian kiểm hàng còn lại (tự giải ngân khi hết giờ)"
        />
      )}

      {/* Action panels */}
      {order.status === 'PAID_HELD' && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Tiền đã được bảo vệ bởi ReLoop Escrow
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Nếu chưa muốn mua nữa, bạn có thể hủy trước khi người bán giao hàng để được hoàn 100%.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setCancelOpen(true)}
            className="min-h-[44px] shrink-0 border-red-200 text-red-700 hover:bg-red-50"
          >
            Hủy đơn & Hoàn tiền
          </Button>
        </div>
      )}

      {order.status === 'SHIPPED' && (
        <form
          onSubmit={handleConfirmHandover}
          className="rounded-xl border border-[#2B6CB0]/25 bg-escrow-soft/50 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-escrow" aria-hidden="true" />
            <div className="flex-1 space-y-3">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Xác nhận bàn giao hàng hóa (Quét mã QR)
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Nếu nhận hàng trực tiếp từ người bán, nhập mã bàn giao trên phiếu gửi hàng để bắt đầu 72 giờ kiểm hàng.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={handoverToken}
                  onChange={(e) => setHandoverToken(e.target.value)}
                  placeholder="Nhập mã HO_..."
                  className="min-h-[44px] bg-white font-mono text-sm"
                  aria-label="Mã bàn giao QR"
                />
                <Button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] shrink-0"
                >
                  {submitting ? 'Đang xác nhận...' : 'Xác nhận đã nhận kiện'}
                </Button>
              </div>
            </div>
          </div>
        </form>
      )}

      {order.status === 'DELIVERED' && (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-accent/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Hãy kiểm tra kỹ sản phẩm trong 72 giờ
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Chỉ bấm xác nhận hài lòng khi sản phẩm đúng mô tả. Sau khi xác nhận, tiền sẽ được giải ngân cho người bán.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDisputeNoticeOpen(true)}
              className="min-h-[44px] border-amber-300 text-amber-900 hover:bg-amber-50"
            >
              <AlertTriangle className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Mở khiếu nại
            </Button>
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="min-h-[44px]"
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Đã nhận hàng & Hài lòng
            </Button>
          </div>
        </div>
      )}

      {(order.status === 'COMPLETED' || order.status === 'RELEASED') &&
        !order.hasReviewed && (
          <ReviewForm orderId={order.id} onSuccess={() => void loadOrder()} />
        )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Items */}
          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Sản phẩm</h2>
            <div className="mt-3 divide-y divide-border">
              {order.items.map((item) => {
                const img = item.listing?.images?.[0]?.url;
                return (
                  <div key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                      {img ? (
                        <img
                          src={img}
                          alt={item.titleSnapshot}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Package className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/san-pham/${item.listing.slug}`}
                        className="line-clamp-2 text-sm font-medium text-foreground hover:text-primary"
                      >
                        {item.titleSnapshot}
                      </Link>
                      {item.offerId && (
                        <span className="mt-1 inline-block rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">
                          Giá trả giá đã chốt
                        </span>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-foreground tabular-price">
                      {formatVnd(item.priceSnapshot)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Address & Shipment */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Địa chỉ nhận hàng</span>
              </div>
              <p className="mt-2 text-sm font-medium text-foreground">
                {order.addressSnapshot?.receiverName || order.buyer.fullName}
              </p>
              {order.addressSnapshot?.phone && (
                <p className="text-xs text-muted-foreground tabular-price">
                  {order.addressSnapshot.phone}
                </p>
              )}
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {formatAddressSnapshot(order.addressSnapshot, order.province)}
              </p>
            </section>

            <section className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Thông tin vận chuyển</span>
              </div>
              {order.shipment ? (
                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    {CARRIER_LABELS[order.shipment.carrier] || order.shipment.carrier}
                  </p>
                  <p className="font-mono text-foreground">
                    Mã vận đơn: {order.shipment.trackingCode}
                  </p>
                  <p>Gửi lúc: {formatDateTimeVN(order.shipment.shippedAt)}</p>
                  {order.shipment.deliveredAt && (
                    <p>Giao lúc: {formatDateTimeVN(order.shipment.deliveredAt)}</p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  Đang chờ người bán đóng gói và tạo vận đơn.
                </p>
              )}
            </section>
          </div>

          {/* Timeline */}
          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Lịch sử trạng thái</h2>
            <ol className="mt-3 space-y-3 border-l-2 border-border pl-4">
              {order.history.map((h) => (
                <li key={h.id} className="relative">
                  <span
                    className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <OrderStatusBadge status={h.toStatus} />
                    <span className="text-[11px] text-muted-foreground tabular-price">
                      {formatDateTimeVN(h.createdAt)}
                    </span>
                  </div>
                  {h.note && (
                    <p className="mt-1 text-xs text-muted-foreground">{h.note}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right column: payment breakdown */}
        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Chi tiết thanh toán
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tạm tính</dt>
                <dd className="font-medium tabular-price">{formatVnd(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Phí vận chuyển</dt>
                <dd className="font-medium tabular-price">{formatVnd(order.shippingFee)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Phí bảo vệ Escrow (2%)</dt>
                <dd className="font-medium tabular-price">{formatVnd(order.protectionFee)}</dd>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-primary">
                  <dt>Giảm giá {order.voucherCode ? `(${order.voucherCode})` : ''}</dt>
                  <dd className="font-medium tabular-price">-{formatVnd(order.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2.5 text-base font-bold">
                <dt>Tổng thanh toán</dt>
                <dd className="text-primary tabular-price">{formatVnd(order.total)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Phương thức: <strong className="text-foreground">{order.payment.provider}</strong>
              {order.payment.paidAt ? ` · ${formatDateTimeVN(order.payment.paidAt)}` : ''}
            </p>
            {order.escrow && order.escrow.refundedAmount > 0 && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                Đã hoàn về ví ReLoop:{' '}
                <strong className="tabular-price">
                  {formatVnd(order.escrow.refundedAmount)}
                </strong>
              </div>
            )}
          </section>

          <EscrowBadge variant="card" />
        </div>
      </div>

      {/* Cancel Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hủy đơn & Hoàn tiền 100%</DialogTitle>
            <DialogDescription>
              Đơn hàng <strong>{order.code}</strong> sẽ bị hủy ngay và{' '}
              <strong className="tabular-price">{formatVnd(order.total)}</strong> sẽ được hoàn về ví ReLoop của bạn.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Lý do hủy đơn (không bắt buộc)..."
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Giữ đơn
            </Button>
            <Button
              variant="destructive"
              disabled={submitting}
              onClick={() => void handleCancelOrder()}
            >
              {submitting ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm received Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận đã nhận hàng & Hài lòng</DialogTitle>
            <DialogDescription>
              Khi xác nhận, hệ thống sẽ hoàn tất đơn <strong>{order.code}</strong> và giải ngân tiền ký quỹ cho người bán. Thao tác này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Kiểm tra thêm
            </Button>
            <Button
              disabled={submitting}
              onClick={() => void handleConfirmReceived()}
            >
              {submitting ? 'Đang giải ngân...' : 'Xác nhận giải ngân'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dispute placeholder modal (implemented in Day 4) */}
      <Dialog open={disputeNoticeOpen} onOpenChange={setDisputeNoticeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mở khiếu nại đơn hàng</DialogTitle>
            <DialogDescription>
              Chức năng nộp khiếu nại kèm ảnh/video bằng chứng và phân xử tranh chấp sẽ được kích hoạt ở Ngày 4 (module Disputes). Tiền ký quỹ của bạn hiện vẫn đang được giữ an toàn tại ReLoop Escrow trong suốt thời gian kiểm hàng 72 giờ.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setDisputeNoticeOpen(false)}>Đã hiểu</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

