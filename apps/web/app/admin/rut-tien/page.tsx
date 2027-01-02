'use client';

import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiRequestError } from '@/lib/api';
import { formatDateTimeVN, formatVnd } from '@/lib/order-types';

interface ReconcileData {
  status: 'OK' | 'MISMATCH';
  checkedGroups: number;
  unbalancedGroups: Array<{ txnGroup: string; debit: number; credit: number }>;
  ledgerEscrowBalance: number;
  heldEscrowSum: number;
  difference: number;
  checkedAt: string;
}

interface WithdrawalRow {
  id: number;
  amount: number;
  bankName: string;
  bankAccount: string;
  accountName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
  wallet: {
    user: {
      id: number;
      fullName: string;
      email: string;
      username: string;
      kycStatus: string;
      riskFlag: boolean;
    };
  };
}

interface WithdrawalsRes {
  items: WithdrawalRow[];
  counts: Record<string, number>;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-red-100 text-red-800 border-red-200' },
};

export default function AdminWithdrawalsPage() {
  const [tab, setTab] = useState('PENDING');
  const [data, setData] = useState<WithdrawalsRes | null>(null);
  const [reconcile, setReconcile] = useState<ReconcileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);

  const [reviewItem, setReviewItem] = useState<{
    row: WithdrawalRow;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadWithdrawals = useCallback(async () => {
    setLoading(true);
    try {
      const qs = tab === 'ALL' ? '?limit=30' : `?status=${tab}&limit=30`;
      const res = await api.get<WithdrawalsRes>(`/admin/withdrawals${qs}`);
      setData(res);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được yêu cầu rút tiền');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  const loadReconcile = useCallback(async () => {
    setReconciling(true);
    try {
      const res = await api.get<ReconcileData>('/admin/ledger/reconcile');
      setReconcile(res);
    } catch {
      toast.error('Không thể chạy đối soát sổ cái');
    } finally {
      setReconciling(false);
    }
  }, []);

  useEffect(() => {
    void loadWithdrawals();
  }, [loadWithdrawals]);

  useEffect(() => {
    void loadReconcile();
  }, [loadReconcile]);

  const handleConfirmReview = async () => {
    if (!reviewItem) return;
    setSubmitting(true);
    try {
      await api.patch(`/admin/withdrawals/${reviewItem.row.id}`, {
        action: reviewItem.action,
        note: note.trim() || undefined,
      });
      toast.success(
        reviewItem.action === 'APPROVE'
          ? `Đã duyệt lệnh rút #${reviewItem.row.id} và ghi bút toán kép.`
          : `Đã từ chối lệnh rút #${reviewItem.row.id} và hoàn số dư về ví.`,
      );
      setReviewItem(null);
      setNote('');
      await Promise.all([loadWithdrawals(), loadReconcile()]);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Xử lý thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Duyệt rút tiền & Đối soát sổ cái
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kiểm tra cân bằng sổ cái kép (ΣNợ = ΣCó) và duyệt lệnh chi trả về ngân hàng cho người bán.
        </p>
      </div>

      {/* Live Ledger Reconcile Card */}
      {reconcile && (
        <div
          className={`flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            reconcile.status === 'OK'
              ? 'border-primary/30 bg-accent/50'
              : 'border-red-300 bg-red-50'
          }`}
        >
          <div className="flex items-start gap-3">
            {reconcile.status === 'OK' ? (
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            ) : (
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-destructive" />
            )}
            <div className="text-sm">
              <p className="font-bold text-foreground">
                Đối soát sổ cái kép: {reconcile.status === 'OK' ? 'CÂN BẰNG (OK)' : 'LỆCH SỐ LIỆU (MISMATCH)'}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-price">
                Đã kiểm {reconcile.checkedGroups} nhóm bút toán · Lệch: {reconcile.unbalancedGroups.length} nhóm ·{' '}
                ESCROW_HOLDING: <strong>{formatVnd(reconcile.ledgerEscrowBalance)}</strong> · Escrow HELD:{' '}
                <strong>{formatVnd(reconcile.heldEscrowSum)}</strong> · Chênh lệch:{' '}
                <strong>{formatVnd(reconcile.difference)}</strong>
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={reconciling}
            onClick={() => void loadReconcile()}
            className="min-h-[40px] shrink-0 bg-white"
          >
            <RefreshCw className={`mr-1.5 h-4 w-4 ${reconciling ? 'animate-spin' : ''}`} />
            Đối soát lại
          </Button>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { key: 'PENDING', label: 'Chờ duyệt' },
          { key: 'APPROVED', label: 'Đã duyệt' },
          { key: 'REJECTED', label: 'Từ chối' },
          { key: 'ALL', label: 'Tất cả' },
        ].map((t) => {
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
            Không có yêu cầu rút tiền nào.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Mã / Ngày tạo</th>
                <th className="px-4 py-3">Người dùng</th>
                <th className="px-4 py-3">Tài khoản ngân hàng</th>
                <th className="px-4 py-3">Số tiền</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((w) => {
                const st = STATUS_META[w.status];
                return (
                  <tr key={w.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="font-bold tabular-price">#{w.id}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTimeVN(w.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-foreground">{w.wallet.user.fullName}</p>
                      <p className="text-muted-foreground">{w.wallet.user.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-foreground">{w.bankName}</p>
                      <p className="font-mono text-muted-foreground">{w.bankAccount} · {w.accountName}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-primary tabular-price">
                      {formatVnd(w.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {w.status === 'PENDING' ? (
                        <div className="inline-flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setReviewItem({ row: w, action: 'REJECT' })}
                            className="min-h-[36px] border-red-200 text-red-700 hover:bg-red-50"
                          >
                            Từ chối
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setReviewItem({ row: w, action: 'APPROVE' })}
                            className="min-h-[36px]"
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Duyệt
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">{w.note || formatDateTimeVN(w.reviewedAt)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={Boolean(reviewItem)} onOpenChange={(o) => !o && setReviewItem(null)}>
        <DialogContent>
          {reviewItem && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {reviewItem.action === 'APPROVE' ? 'Duyệt chi trả' : 'Từ chối'} lệnh rút #{reviewItem.row.id}
                </DialogTitle>
                <DialogDescription>
                  Số tiền <strong className="tabular-price">{formatVnd(reviewItem.row.amount)}</strong> cho{' '}
                  <strong>{reviewItem.row.wallet.user.fullName}</strong> ({reviewItem.row.bankName} · {reviewItem.row.bankAccount}).
                  {reviewItem.action === 'APPROVE'
                    ? ' Hệ thống sẽ ghi bút toán Nợ SELLER_WALLET / Có PAYOUT_EXTERNAL.'
                    : ' Hệ thống sẽ hoàn lại số tiền này vào số dư khả dụng của ví.'}
                </DialogDescription>
              </DialogHeader>
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú (mã giao dịch ngân hàng hoặc lý do từ chối)..."
              />
              <DialogFooter>
                <Button variant="outline" onClick={() => setReviewItem(null)}>
                  Hủy
                </Button>
                <Button
                  variant={reviewItem.action === 'APPROVE' ? 'default' : 'destructive'}
                  disabled={submitting}
                  onClick={() => void handleConfirmReview()}
                >
                  {submitting ? 'Đang xử lý...' : reviewItem.action === 'APPROVE' ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

