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
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  DISPUTE_REASON_LABELS,
  DISPUTE_STATUS_LABELS,
  type DisputeReason,
  type DisputeStatus,
} from '@reloop/shared';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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

const DISPUTE_REASONS = Object.entries(DISPUTE_REASON_LABELS) as Array<
  [DisputeReason, { label: string }]
>;

interface UploadedEvidence {
  url: string;
  type: 'IMAGE' | 'VIDEO';
}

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
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState<DisputeReason>('NOT_AS_DESCRIBED');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [disputeEvidences, setDisputeEvidences] = useState<UploadedEvidence[]>([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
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
    if (token) setHandoverToken(token);
  }, [searchParams]);

  const handleUploadEvidence = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingEvidence(true);
    try {
      const next = [...disputeEvidences];
      for (const file of Array.from(files)) {
        if (next.length >= 6) break;
        const form = new FormData();
        form.append('file', file);
        const res = await api.post<{ url: string }>('/uploads', form);
        const isVideo = file.type.startsWith('video/');
        next.push({ url: res.url, type: isVideo ? 'VIDEO' : 'IMAGE' });
      }
      setDisputeEvidences(next);
      toast.success('Đã tải bằng chứng lên thành công');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Tải file thất bại');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    if (disputeDesc.trim().length < 10) {
      toast.error('Vui lòng mô tả chi tiết tối thiểu 10 ký tự');
      return;
    }
    if (disputeEvidences.length === 0) {
      toast.error('Vui lòng đính kèm ít nhất 1 ảnh hoặc video bằng chứng');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/disputes', {
        orderCode: order.code,
        reason: disputeReason,
        description: disputeDesc.trim(),
        evidences: disputeEvidences,
      });
      toast.success('Đã mở khiếu nại và đóng băng tiền ký quỹ Escrow.');
      setDisputeOpen(false);
      setDisputeDesc('');
      setDisputeEvidences([]);
      await loadOrder();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Mở khiếu nại thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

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

  const dStatusMeta = order.dispute
    ? DISPUTE_STATUS_LABELS[order.dispute.status as DisputeStatus]
    : null;
  const dReasonMeta = order.dispute
    ? DISPUTE_REASON_LABELS[order.dispute.reason as DisputeReason]
    : null;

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

      {/* Dispute Summary Card */}
      {order.dispute && (
        <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-amber-950">
                Thông tin khiếu nại #{order.dispute.id}
              </h2>
            </div>
            {dStatusMeta && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${dStatusMeta.badgeClass}`}
              >
                {dStatusMeta.label}
              </span>
            )}
          </div>
          <p className="text-xs text-amber-950">
            <strong>Lý do:</strong> {dReasonMeta?.label || order.dispute.reason}
          </p>
          <p className="text-sm text-foreground">{order.dispute.description}</p>

          {order.dispute.evidences && order.dispute.evidences.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Bằng chứng đã đính kèm ({order.dispute.evidences.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {order.dispute.evidences.map((ev) => (
                  <a
                    key={ev.id}
                    href={ev.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative h-20 w-20 overflow-hidden rounded-lg border border-border bg-white"
                  >
                    {ev.type === 'VIDEO' ? (
                      <div className="flex h-full w-full items-center justify-center text-[11px] font-medium text-escrow">
                        Xem video
                      </div>
                    ) : (
                      <img
                        src={ev.url}
                        alt="Bằng chứng khiếu nại"
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute bottom-0 left-0 right-0 bg-black/60 px-1 py-0.5 text-center text-[9px] text-white">
                      {ev.uploaderId === order.buyerId ? 'Bạn' : 'Người bán'}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {order.dispute.sellerResponse && (
            <div className="rounded-lg border border-border bg-card p-3 text-xs">
              <p className="font-semibold text-foreground">
                Phản hồi từ người bán{' '}
                {order.dispute.sellerRespondedAt
                  ? `(${formatDateTimeVN(order.dispute.sellerRespondedAt)})`
                  : ''}
              </p>
              <p className="mt-1 text-muted-foreground">{order.dispute.sellerResponse}</p>
              {order.dispute.sellerProposal != null && (
                <p className="mt-1 font-medium text-primary tabular-price">
                  Đề xuất hoàn tiền: {formatVnd(order.dispute.sellerProposal)}
                </p>
              )}
            </div>
          )}

          {order.dispute.resolution && (
            <div className="rounded-lg border border-primary/30 bg-white p-3 text-xs">
              <p className="font-semibold text-primary">
                Kết luận phân xử{' '}
                {order.dispute.resolvedAt
                  ? `(${formatDateTimeVN(order.dispute.resolvedAt)})`
                  : ''}
              </p>
              <p className="mt-1 text-foreground">{order.dispute.resolution}</p>
              {order.dispute.refundAmount != null && order.dispute.refundAmount > 0 && (
                <p className="mt-1 font-bold text-primary tabular-price">
                  Số tiền đã hoàn về ví: {formatVnd(order.dispute.refundAmount)}
                </p>
              )}
            </div>
          )}
        </section>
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
              Nếu sản phẩm không đúng mô tả, mở khiếu nại kèm bằng chứng để ReLoop Escrow đóng băng tiền và phân xử.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDisputeOpen(true)}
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

      {/* Real Dispute Dialog */}
      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Mở khiếu nại đơn {order.code}</DialogTitle>
            <DialogDescription>
              Tiền ký quỹ sẽ lập tức bị đóng băng. Người bán có 48 giờ để phản hồi, sau đó Admin ReLoop sẽ phân xử trong tối đa 5 ngày làm việc.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleOpenDispute} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dispute-reason">Lý do khiếu nại</Label>
              <Select
                value={disputeReason}
                onValueChange={(v) => setDisputeReason(v as DisputeReason)}
              >
                <SelectTrigger id="dispute-reason" className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DISPUTE_REASONS.map(([key, meta]) => (
                    <SelectItem key={key} value={key}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dispute-desc">Mô tả vấn đề (tối thiểu 10 ký tự)</Label>
              <Textarea
                id="dispute-desc"
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                placeholder="Mô tả chi tiết tình trạng sản phẩm thực tế so với tin đăng..."
                rows={4}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Bằng chứng ảnh/video (bắt buộc ít nhất 1 tệp)</Label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition hover:border-primary">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadingEvidence ? 'Đang tải...' : 'Tải ảnh / video'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,video/mp4"
                    multiple
                    className="sr-only"
                    disabled={uploadingEvidence || disputeEvidences.length >= 6}
                    onChange={(e) => void handleUploadEvidence(e.target.files)}
                  />
                </label>
                {disputeEvidences.map((ev, idx) => (
                  <div
                    key={ev.url + idx}
                    className="relative h-14 w-14 overflow-hidden rounded-lg border border-border bg-secondary"
                  >
                    {ev.type === 'VIDEO' ? (
                      <div className="flex h-full w-full items-center justify-center text-[10px] font-medium">
                        VIDEO
                      </div>
                    ) : (
                      <img src={ev.url} alt="" className="h-full w-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDisputeEvidences((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Xóa bằng chứng"
                      className="absolute right-0.5 top-0.5 rounded bg-black/60 p-0.5 text-white hover:bg-black"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDisputeOpen(false)}>
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={submitting || uploadingEvidence}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                {submitting ? 'Đang gửi...' : 'Gửi khiếu nại'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
