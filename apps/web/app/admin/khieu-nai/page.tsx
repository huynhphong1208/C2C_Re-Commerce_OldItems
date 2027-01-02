'use client';

import {
  AlertTriangle,
  Clock,
  Loader2,
  Scale,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  DISPUTE_REASON_LABELS,
  DISPUTE_STATUS_LABELS,
  type DisputeReason,
  type DisputeStatus,
} from '@reloop/shared';
import { OrderStatusBadge } from '@/components/order/OrderStatusBadge';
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
import { formatDateTimeVN, formatVnd } from '@/lib/order-types';

interface DisputeRow {
  id: number;
  reason: DisputeReason;
  description: string;
  status: DisputeStatus;
  sellerResponse: string | null;
  sellerProposal: number | null;
  sellerRespondedAt: string | null;
  resolution: string | null;
  refundAmount: number | null;
  sellerDeadline: string;
  slaDeadline: string;
  createdAt: string;
  resolvedAt: string | null;
  evidences: Array<{
    id: number;
    uploaderId: number;
    url: string;
    type: string;
  }>;
  order: {
    id: number;
    code: string;
    status: any;
    total: number;
    subtotal: number;
    shippingFee: number;
    protectionFee: number;
    buyerId: number;
    sellerId: number;
    buyer: { id: number; fullName: string; username: string; email: string };
    seller: {
      id: number;
      fullName: string;
      username: string;
      email: string;
      reputationScore: number;
      riskFlag: boolean;
    };
    escrow: { status: string; amountHeld: number; refundedAmount: number } | null;
  };
}

interface DisputesRes {
  items: DisputeRow[];
  counts: Record<string, number>;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const TABS: Array<{ key: string; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Mới mở' },
  { key: 'SELLER_RESPONDED', label: 'Đã phản hồi' },
  { key: 'RESOLVED_REFUND', label: 'Hoàn 100%' },
  { key: 'RESOLVED_PARTIAL', label: 'Hoàn 1 phần' },
  { key: 'RESOLVED_REJECT', label: 'Bác khiếu nại' },
];

export default function AdminDisputesPage() {
  const [tab, setTab] = useState('ALL');
  const [q, setQ] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [data, setData] = useState<DisputesRes | null>(null);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<DisputeRow | null>(null);
  const [decision, setDecision] = useState<'REFUND' | 'PARTIAL' | 'REJECT'>('REFUND');
  const [refundAmount, setRefundAmount] = useState('');
  const [resolution, setResolution] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (tab !== 'ALL') params.set('status', tab);
      if (searchTerm.trim()) params.set('q', searchTerm.trim());
      const res = await api.get<DisputesRes>(`/admin/disputes?${params.toString()}`);
      setData(res);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được danh sách khiếu nại');
    } finally {
      setLoading(false);
    }
  }, [tab, searchTerm]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openArbitration = (d: DisputeRow) => {
    setSelected(d);
    setDecision(d.sellerProposal ? 'PARTIAL' : 'REFUND');
    setRefundAmount(d.sellerProposal ? String(d.sellerProposal) : String(Math.round(d.order.total * 0.4)));
    setResolution('');
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (resolution.trim().length < 5) {
      toast.error('Vui lòng nhập nội dung kết luận phân xử tối thiểu 5 ký tự');
      return;
    }
    const amt = Number(refundAmount);
    if (decision === 'PARTIAL' && (!Number.isInteger(amt) || amt <= 0 || amt >= selected.order.total)) {
      toast.error(`Số tiền hoàn một phần phải lớn hơn 0 và nhỏ hơn ${formatVnd(selected.order.total)}`);
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/admin/disputes/${selected.id}/resolve`, {
        result: decision,
        refundAmount: decision === 'PARTIAL' ? amt : undefined,
        resolution: resolution.trim(),
      });
      toast.success(`Đã phân xử khiếu nại #${selected.id} thành công.`);
      setSelected(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Phân xử thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const isResolvable = (s: DisputeStatus) =>
    s === 'OPEN' || s === 'SELLER_RESPONDED' || s === 'UNDER_REVIEW';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Phân xử khiếu nại
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Đối chiếu bằng chứng hai bên và quyết định hoàn tiền / hoàn một phần / giải ngân.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchTerm(q);
          }}
          className="flex w-full gap-2 sm:w-72"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm mã đơn (RL...)"
              className="min-h-[44px] pl-9"
            />
          </div>
          <Button type="submit" variant="outline" className="min-h-[44px]">
            Tìm
          </Button>
        </form>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition ${
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/50'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-price ${
                  active ? 'bg-white/20 text-white' : 'bg-secondary text-muted-foreground'
                }`}
              >
                {data?.counts?.[t.key] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">
            Không có khiếu nại nào trong mục này.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Khiếu nại / Đơn</th>
                <th className="px-4 py-3">Người mua / Bán</th>
                <th className="px-4 py-3">Lý do</th>
                <th className="px-4 py-3">Giá trị ký quỹ</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Hạn SLA</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((d) => {
                const stMeta = DISPUTE_STATUS_LABELS[d.status];
                const rMeta = DISPUTE_REASON_LABELS[d.reason];
                const slaLeftHours = Math.round(
                  (new Date(d.slaDeadline).getTime() - Date.now()) / (3600 * 1000),
                );
                return (
                  <tr key={d.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="font-bold text-foreground tabular-price">#{d.id}</p>
                      <p className="text-xs text-muted-foreground tabular-price">{d.order.code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-foreground">Mua: {d.order.buyer.fullName}</p>
                      <p className="text-muted-foreground">
                        Bán: {d.order.seller.fullName}{' '}
                        {d.order.seller.riskFlag && (
                          <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-red-100 px-1 py-0.5 text-[10px] font-semibold text-red-700">
                            <AlertTriangle className="h-2.5 w-2.5" /> Rủi ro
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">{rMeta?.label || d.reason}</td>
                    <td className="px-4 py-3 font-semibold text-primary tabular-price">
                      {formatVnd(d.order.total)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${stMeta?.badgeClass}`}>
                        {stMeta?.label || d.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {isResolvable(d.status) ? (
                        <span
                          className={`inline-flex items-center gap-1 tabular-price ${
                            slaLeftHours < 0
                              ? 'font-semibold text-destructive'
                              : slaLeftHours < 24
                                ? 'font-medium text-amber-700'
                                : 'text-muted-foreground'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          {slaLeftHours < 0 ? 'Quá hạn' : `${slaLeftHours}h`}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{formatDateTimeVN(d.resolvedAt)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant={isResolvable(d.status) ? 'default' : 'outline'}
                        onClick={() => openArbitration(d)}
                        className="min-h-[36px]"
                      >
                        <Scale className="mr-1.5 h-3.5 w-3.5" />
                        {isResolvable(d.status) ? 'Phân xử' : 'Xem hồ sơ'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* 2-Column Arbitration Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>Phân xử khiếu nại #{selected.id} · Đơn {selected.order.code}</span>
                  <OrderStatusBadge status={selected.order.status} />
                </DialogTitle>
                <DialogDescription>
                  Giá trị ký quỹ đang giữ:{' '}
                  <strong className="text-primary tabular-price">
                    {formatVnd(selected.order.total)}
                  </strong>{' '}
                  · Lý do: <strong>{DISPUTE_REASON_LABELS[selected.reason]?.label}</strong>
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Buyer Column */}
                <div className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-escrow">
                    Người mua: {selected.order.buyer.fullName}
                  </h3>
                  <p className="text-sm text-foreground">{selected.description}</p>
                  <div className="flex flex-wrap gap-2">
                    {selected.evidences
                      .filter((ev) => ev.uploaderId === selected.order.buyerId)
                      .map((ev) => (
                        <a
                          key={ev.id}
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-24 w-24 overflow-hidden rounded-lg border border-border bg-white"
                        >
                          {ev.type === 'VIDEO' ? (
                            <div className="flex h-full items-center justify-center text-xs text-escrow">Video</div>
                          ) : (
                            <img src={ev.url} alt="" className="h-full w-full object-cover" />
                          )}
                        </a>
                      ))}
                  </div>
                </div>

                {/* Seller Column */}
                <div className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-primary">
                    Người bán: {selected.order.seller.fullName} ({selected.order.seller.reputationScore}★)
                  </h3>
                  {selected.sellerResponse ? (
                    <>
                      <p className="text-sm text-foreground">{selected.sellerResponse}</p>
                      {selected.sellerProposal != null && (
                        <p className="text-xs font-semibold text-primary tabular-price">
                          Đề xuất hoàn tiền: {formatVnd(selected.sellerProposal)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs italic text-muted-foreground">
                      Người bán chưa gửi phản hồi (hạn: {formatDateTimeVN(selected.sellerDeadline)}).
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {selected.evidences
                      .filter((ev) => ev.uploaderId === selected.order.sellerId)
                      .map((ev) => (
                        <a
                          key={ev.id}
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-24 w-24 overflow-hidden rounded-lg border border-border bg-white"
                        >
                          {ev.type === 'VIDEO' ? (
                            <div className="flex h-full items-center justify-center text-xs text-escrow">Video</div>
                          ) : (
                            <img src={ev.url} alt="" className="h-full w-full object-cover" />
                          )}
                        </a>
                      ))}
                  </div>
                </div>
              </div>

              {isResolvable(selected.status) ? (
                <form onSubmit={handleResolve} className="space-y-4 rounded-xl border border-primary/25 bg-card p-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="arb-decision">Quyết định phân xử</Label>
                      <Select
                        value={decision}
                        onValueChange={(v) => setDecision(v as typeof decision)}
                      >
                        <SelectTrigger id="arb-decision" className="min-h-[44px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="REFUND">Hoàn tiền 100% cho người mua</SelectItem>
                          <SelectItem value="PARTIAL">Hoàn một phần (chia Escrow)</SelectItem>
                          <SelectItem value="REJECT">Bác khiếu nại — Giải ngân người bán</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {decision === 'PARTIAL' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="arb-amt">
                          Số tiền hoàn người mua (tối đa {formatVnd(selected.order.total - 1000)})
                        </Label>
                        <Input
                          id="arb-amt"
                          type="number"
                          min={1000}
                          max={selected.order.total - 1000}
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          className="min-h-[44px] tabular-price"
                          required
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="arb-res">Lý do & kết luận phân xử</Label>
                    <Textarea
                      id="arb-res"
                      rows={3}
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value)}
                      placeholder="Ghi rõ căn cứ dựa trên bằng chứng hai bên..."
                      required
                    />
                  </div>

                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                      Đóng
                    </Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting ? 'Đang thực thi sổ cái...' : 'Xác nhận phân xử'}
                    </Button>
                  </DialogFooter>
                </form>
              ) : (
                <div className="rounded-xl border border-primary/25 bg-accent/40 p-4 text-sm">
                  <p className="font-semibold text-primary">Đã hoàn tất phân xử</p>
                  <p className="mt-1 text-foreground">{selected.resolution || '—'}</p>
                  {selected.refundAmount != null && (
                    <p className="mt-1 text-xs font-medium tabular-price">
                      Số tiền hoàn: {formatVnd(selected.refundAmount)}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

