'use client';

import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  FileText,
  Loader2,
  MapPin,
  Package,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  DISPUTE_REASON_LABELS,
  DISPUTE_STATUS_LABELS,
  type DisputeReason,
  type DisputeStatus,
} from '@reloop/shared';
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

interface HandoverQrResponse {
  orderCode: string;
  carrier: string;
  trackingCode: string;
  handoverToken: string;
  handoverUrl: string;
  qrDataUrl: string;
  deliveredAt: string | null;
}

export default function SellerOrderDetailPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code;

  const [order, setOrder] = useState<OrderDetailView | null>(null);
  const [handoverQr, setHandoverQr] = useState<HandoverQrResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [carrier, setCarrier] = useState<'GHN_MOCK' | 'GHTK_MOCK' | 'MEETUP'>('GHN_MOCK');
  const [trackingCode, setTrackingCode] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Dispute response state
  const [respAction, setRespAction] = useState<'ACCEPT_REFUND' | 'PROPOSE_PARTIAL' | 'REJECT'>('REJECT');
  const [respAmount, setRespAmount] = useState('');
  const [respMsg, setRespMsg] = useState('');
  const [respEvidences, setRespEvidences] = useState<Array<{ url: string; type: 'IMAGE' | 'VIDEO' }>>([]);
  const [uploading, setUploading] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<OrderDetailView>(
        `/orders/${encodeURIComponent(code)}`,
      );
      setOrder(data);
      if (data.shipment) {
        try {
          const qr = await api.get<HandoverQrResponse>(
            `/orders/${encodeURIComponent(code)}/handover-qr`,
          );
          setHandoverQr(qr);
        } catch {
          setHandoverQr(null);
        }
      } else {
        setHandoverQr(null);
      }
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể tải chi tiết đơn bán.',
      );
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const handleUploadRespEvidence = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const next = [...respEvidences];
      for (const file of Array.from(files)) {
        if (next.length >= 6) break;
        const form = new FormData();
        form.append('file', file);
        const res = await api.post<{ url: string }>('/uploads', form);
        next.push({ url: res.url, type: file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE' });
      }
      setRespEvidences(next);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Tải file thất bại');
    } finally {
      setUploading(false);
    }
  };

  const handleRespondDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order?.dispute) return;
    if (respMsg.trim().length < 5) {
      toast.error('Vui lòng nhập nội dung phản hồi tối thiểu 5 ký tự');
      return;
    }
    const proposalAmt = Number(respAmount);
    if (respAction === 'PROPOSE_PARTIAL' && (!Number.isInteger(proposalAmt) || proposalAmt <= 0 || proposalAmt >= order.total)) {
      toast.error(`Số tiền đề xuất phải từ 1.000đ đến dưới ${formatVnd(order.total)}`);
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/disputes/${order.dispute.id}/respond`, {
        action: respAction,
        amount: respAction === 'PROPOSE_PARTIAL' ? proposalAmt : undefined,
        message: respMsg.trim(),
        evidences: respEvidences.length > 0 ? respEvidences : undefined,
      });
      toast.success(
        respAction === 'ACCEPT_REFUND'
          ? 'Đã chấp nhận hoàn tiền 100% cho người mua.'
          : 'Đã gửi phản hồi khiếu nại lên Admin ReLoop xem xét.',
      );
      setRespMsg('');
      setRespAmount('');
      setRespEvidences([]);
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Gửi phản hồi thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${encodeURIComponent(order.code)}/ship`, {
        carrier,
        trackingCode: trackingCode.trim() || undefined,
      });
      toast.success('Đã xác nhận gửi hàng và tạo mã QR bàn giao.');
      setTrackingCode('');
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Gửi hàng thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${encodeURIComponent(order.code)}/reject`, {
        reason: rejectReason.trim() || undefined,
      });
      toast.success('Đã từ chối đơn và hoàn 100% tiền cho người mua.');
      setRejectOpen(false);
      setRejectReason('');
      await loadOrder();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Từ chối đơn thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyHandoverLink = async () => {
    if (!handoverQr) return;
    try {
      await navigator.clipboard.writeText(handoverQr.handoverUrl);
      toast.success('Đã sao chép đường dẫn xác nhận bàn giao');
    } catch {
      toast.error('Không thể sao chép, vui lòng copy thủ công');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm text-muted-foreground">Đang tải thông tin đơn bán...</p>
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
          <Link href="/kenh-nguoi-ban/don-ban">Quay lại danh sách đơn bán</Link>
        </Button>
      </div>
    );
  }

  const commissionPercent = Math.round(order.commissionRate * 100);
  const dStatusMeta = order.dispute
    ? DISPUTE_STATUS_LABELS[order.dispute.status as DisputeStatus]
    : null;
  const dReasonMeta = order.dispute
    ? DISPUTE_REASON_LABELS[order.dispute.reason as DisputeReason]
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 print:hidden">
        <div className="space-y-1.5">
          <Link
            href="/kenh-nguoi-ban/don-ban"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Quay lại Đơn bán
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-foreground tabular-price">
              {order.code}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Đặt lúc {formatDateTimeVN(order.createdAt)} · Người mua:{' '}
            <strong className="text-foreground">{order.buyer.fullName}</strong>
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
                Biên lai PDF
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

      <div className="print:hidden">
        <EscrowStepper status={order.status} />
      </div>

      {order.status === 'PAID_HELD' && order.shipDeadline && (
        <div className="print:hidden">
          <OrderCountdown
            deadline={order.shipDeadline}
            label="Hạn gửi hàng còn lại (quá hạn sẽ tự hủy & trừ 0.2 điểm uy tín)"
          />
        </div>
      )}

      {/* Seller Dispute Panel */}
      {order.dispute && (
        <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-amber-950">
                Khiếu nại từ người mua #{order.dispute.id}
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

          {order.dispute.status === 'OPEN' && (
            <OrderCountdown
              deadline={order.dispute.sellerDeadline}
              label="Hạn phản hồi (quá 48h hệ thống tự xử người mua thắng)"
            />
          )}

          <div className="space-y-1.5 text-sm">
            <p className="text-xs text-amber-950">
              <strong>Lý do:</strong> {dReasonMeta?.label || order.dispute.reason}
            </p>
            <p>{order.dispute.description}</p>
          </div>

          {order.dispute.evidences && order.dispute.evidences.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {order.dispute.evidences.map((ev) => (
                <a
                  key={ev.id}
                  href={ev.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative h-20 w-20 overflow-hidden rounded-lg border border-border bg-white"
                >
                  {ev.type === 'VIDEO' ? (
                    <div className="flex h-full w-full items-center justify-center text-[11px] font-medium text-escrow">
                      Xem video
                    </div>
                  ) : (
                    <img src={ev.url} alt="" className="h-full w-full object-cover" />
                  )}
                  <span className="absolute bottom-0 left-0 right-0 bg-black/60 px-1 py-0.5 text-center text-[9px] text-white">
                    {ev.uploaderId === order.buyerId ? 'Người mua' : 'Bạn'}
                  </span>
                </a>
              ))}
            </div>
          )}

          {order.dispute.status === 'OPEN' && (
            <form
              onSubmit={handleRespondDispute}
              className="space-y-3 rounded-xl border border-border bg-card p-4"
            >
              <h3 className="text-sm font-semibold text-foreground">
                Phản hồi khiếu nại
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="resp-action">Phương án xử lý</Label>
                  <Select
                    value={respAction}
                    onValueChange={(v) => setRespAction(v as typeof respAction)}
                  >
                    <SelectTrigger id="resp-action" className="min-h-[44px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="REJECT">Từ chối & gửi bằng chứng phản bác</SelectItem>
                      <SelectItem value="PROPOSE_PARTIAL">Đề xuất hoàn một phần</SelectItem>
                      <SelectItem value="ACCEPT_REFUND">Chấp nhận hoàn tiền 100%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {respAction === 'PROPOSE_PARTIAL' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="resp-amount">Số tiền đề xuất hoàn (tối đa {formatVnd(order.total - 1000)})</Label>
                    <Input
                      id="resp-amount"
                      type="number"
                      min={1000}
                      max={order.total - 1000}
                      value={respAmount}
                      onChange={(e) => setRespAmount(e.target.value)}
                      placeholder="VD: 100000"
                      className="min-h-[44px] tabular-price"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="resp-msg">Giải trình gửi Admin & người mua</Label>
                <Textarea
                  id="resp-msg"
                  rows={3}
                  value={respMsg}
                  onChange={(e) => setRespMsg(e.target.value)}
                  placeholder="Trình bày rõ tình trạng sản phẩm trước khi gửi hàng..."
                  required
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:border-primary">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploading ? 'Đang tải...' : 'Thêm bằng chứng phản bác'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,video/mp4"
                    multiple
                    className="sr-only"
                    disabled={uploading || respEvidences.length >= 6}
                    onChange={(e) => void handleUploadRespEvidence(e.target.files)}
                  />
                </label>
                {respEvidences.map((ev, i) => (
                  <div key={ev.url + i} className="relative h-12 w-12 overflow-hidden rounded border border-border">
                    <img src={ev.url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setRespEvidences((p) => p.filter((_, idx) => idx !== i))}
                      className="absolute right-0 top-0 bg-black/60 p-0.5 text-white"
                      aria-label="Xóa"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              <Button type="submit" disabled={submitting || uploading} className="min-h-[44px]">
                {submitting ? 'Đang gửi...' : 'Gửi phản hồi'}
              </Button>
            </form>
          )}

          {order.dispute.resolution && (
            <div className="rounded-lg border border-primary/30 bg-white p-3 text-xs">
              <p className="font-semibold text-primary">Kết luận phân xử</p>
              <p className="mt-1 text-foreground">{order.dispute.resolution}</p>
            </div>
          )}
        </section>
      )}

      {/* Ship Form */}
      {order.status === 'PAID_HELD' && (
        <form
          onSubmit={handleShip}
          className="rounded-xl border border-primary/25 bg-card p-4 sm:p-5 print:hidden"
        >
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-foreground">
              Xác nhận gửi hàng & Tạo phiếu QR bàn giao
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Nếu để trống mã vận đơn, hệ thống sẽ tự sinh mã vận đơn mô phỏng.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="carrier">Đơn vị vận chuyển</Label>
              <Select
                value={carrier}
                onValueChange={(v) => setCarrier(v as typeof carrier)}
              >
                <SelectTrigger id="carrier" className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GHN_MOCK">GHN (Giao Hàng Nhanh)</SelectItem>
                  <SelectItem value="GHTK_MOCK">GHTK (Giao Hàng Tiết Kiệm)</SelectItem>
                  <SelectItem value="MEETUP">Gặp mặt / Tự bàn giao</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trackingCode">Mã vận đơn (tùy chọn)</Label>
              <Input
                id="trackingCode"
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="VD: GHN1234567890"
                className="min-h-[44px] font-mono"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectOpen(true)}
              className="min-h-[44px] border-red-200 text-red-700 hover:bg-red-50"
            >
              Từ chối đơn hàng
            </Button>
            <Button type="submit" disabled={submitting} className="min-h-[44px]">
              {submitting ? 'Đang xử lý...' : 'Xác nhận đã gửi hàng'}
            </Button>
          </div>
        </form>
      )}

      {/* Printable Handover QR slip */}
      {order.shipment && handoverQr && (
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="mx-auto shrink-0 rounded-xl border border-border bg-white p-3 sm:mx-0">
              <img
                src={handoverQr.qrDataUrl}
                alt={`Mã QR bàn giao đơn ${order.code}`}
                className="h-40 w-40"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 text-primary">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Phiếu gửi hàng & QR bàn giao
                </span>
              </div>
              <h2 className="text-lg font-bold text-foreground tabular-price">
                Đơn {order.code}
              </h2>
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>
                  Đơn vị vận chuyển:{' '}
                  <strong className="text-foreground">{order.shipment.carrier}</strong>
                </p>
                <p>
                  Mã vận đơn:{' '}
                  <strong className="font-mono text-foreground">
                    {order.shipment.trackingCode}
                  </strong>
                </p>
                <p>
                  Mã bàn giao QR:{' '}
                  <strong className="font-mono text-foreground">
                    {handoverQr.handoverToken}
                  </strong>
                </p>
                <p>
                  Người nhận:{' '}
                  <strong className="text-foreground">
                    {order.addressSnapshot?.receiverName || order.buyer.fullName}
                  </strong>
                  {order.addressSnapshot?.phone ? ` · ${order.addressSnapshot.phone}` : ''}
                </p>
                <p>{formatAddressSnapshot(order.addressSnapshot, order.province)}</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void copyHandoverLink()}
                  className="min-h-[40px]"
                >
                  <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Copy link bàn giao
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.print()}
                  className="min-h-[40px]"
                >
                  <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  In phiếu gửi hàng
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {(order.status === 'COMPLETED' || order.status === 'RELEASED') &&
        !order.hasReviewed && (
          <div className="print:hidden">
            <ReviewForm orderId={order.id} onSuccess={() => void loadOrder()} />
          </div>
        )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 print:hidden">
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
                      <p className="line-clamp-2 text-sm font-medium text-foreground">
                        {item.titleSnapshot}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Khối lượng: {item.listing?.weightG ?? 300}g
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-price">
                      {formatVnd(item.priceSnapshot)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Địa chỉ giao hàng</span>
            </div>
            <p className="mt-2 text-sm font-medium text-foreground">
              {order.addressSnapshot?.receiverName || order.buyer.fullName}
              {order.addressSnapshot?.phone ? ` · ${order.addressSnapshot.phone}` : ''}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatAddressSnapshot(order.addressSnapshot, order.province)}
            </p>
          </section>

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

        <section className="h-fit rounded-xl border border-border bg-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Đối soát doanh thu người bán
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Giá bán hàng hóa</dt>
              <dd className="font-medium tabular-price">{formatVnd(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Phí vận chuyển</dt>
              <dd className="font-medium tabular-price">{formatVnd(order.shippingFee)}</dd>
            </div>
            <div className="flex justify-between text-amber-800">
              <dt>Hoa hồng sàn ({commissionPercent}%)</dt>
              <dd className="font-medium tabular-price">
                -{formatVnd(order.effectiveCommission)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2.5 text-base font-bold">
              <dt>Thực nhận về ví</dt>
              <dd className="text-primary tabular-price">
                {formatVnd(order.estimatedSellerNet)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Sau khi giải ngân, tiền vào số dư <strong>Chờ đối soát 24h</strong> rồi tự động chuyển sang số dư <strong>Khả dụng</strong> để rút về ngân hàng.
          </p>
        </section>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Từ chối đơn hàng {order.code}</DialogTitle>
            <DialogDescription>
              Đơn hàng sẽ chuyển sang trạng thái đã hủy và hệ thống sẽ hoàn 100% tiền ký quỹ cho người mua. Sản phẩm sẽ trở về trạng thái đang bán.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Nhập lý do từ chối (VD: hết hàng, phát hiện lỗi mới)..."
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="destructive"
              disabled={submitting}
              onClick={() => void handleReject()}
            >
              {submitting ? 'Đang xử lý...' : 'Xác nhận từ chối'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
