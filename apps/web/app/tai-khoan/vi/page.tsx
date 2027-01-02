'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Loader2,
  ShieldCheck,
  Wallet as WalletIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { KYC_STATUS_LABELS, type KycStatus } from '@reloop/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, ApiRequestError } from '@/lib/api';
import { formatDateTimeVN, formatVnd } from '@/lib/order-types';

interface WalletData {
  available: number;
  pending: number;
  kycStatus: KycStatus;
  minWithdraw: number;
  maxWithdrawPerDay: number;
  todayWithdrawCount: number;
  transactions: Array<{
    id: number;
    txnGroup: string;
    account: string;
    debit: number;
    credit: number;
    memo: string;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: number;
    amount: number;
    bankName: string;
    bankAccount: string;
    accountName: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    note: string | null;
    createdAt: string;
    reviewedAt: string | null;
  }>;
}

const WITHDRAW_STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Đã chuyển khoản', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', cls: 'bg-red-100 text-red-800 border-red-200' },
};

export default function WalletPage() {
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('Vietcombank');
  const [bankAccount, setBankAccount] = useState('');
  const [accountName, setAccountName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<WalletData>('/wallet');
      setData(res);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được dữ liệu ví');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const amt = Number(amount);
    if (!Number.isInteger(amt) || amt < data.minWithdraw) {
      toast.error(`Số tiền rút tối thiểu là ${formatVnd(data.minWithdraw)}`);
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/wallet/withdraw', {
        amount: amt,
        bankName,
        bankAccount,
        accountName,
      });
      toast.success('Đã tạo lệnh rút tiền. Số dư đã được giữ chỗ chờ Admin duyệt.');
      setAmount('');
      setBankAccount('');
      setAccountName('');
      await loadWallet();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Tạo lệnh rút tiền thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm text-muted-foreground">Đang tải thông tin Ví ReLoop...</p>
      </div>
    );
  }

  const kycMeta = KYC_STATUS_LABELS[data.kycStatus];
  const remainingToday = Math.max(0, data.maxWithdrawPerDay - data.todayWithdrawCount);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Ví ReLoop</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Theo dõi số dư bán hàng, tiền hoàn từ Escrow và yêu cầu rút tiền về ngân hàng.
        </p>
      </div>

      {/* Balance cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-primary/25 bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Số dư khả dụng (có thể rút)
            </span>
            <WalletIcon className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-primary tabular-price">
            {formatVnd(data.available)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Còn <strong>{remainingToday}/{data.maxWithdrawPerDay}</strong> lượt rút tiền hôm nay
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Chờ đối soát 24 giờ
            </span>
            <Clock className="h-4 w-4 text-escrow" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-foreground tabular-price">
            {formatVnd(data.pending)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Tiền mới giải ngân tự động chuyển sang Khả dụng sau 24h.
          </p>
        </div>
      </div>

      {/* KYC banner or withdraw form */}
      {data.kycStatus !== 'VERIFIED' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Cần xác thực eKYC để rút tiền ({kycMeta.label})
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                Theo quy định BR-46, chỉ tài khoản đã xác thực CCCD mới có thể tạo lệnh rút tiền về ngân hàng.
              </p>
            </div>
          </div>
          <Button asChild className="min-h-[44px] shrink-0">
            <Link href="/tai-khoan/ho-so">Xác thực eKYC ngay</Link>
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleWithdraw}
          className="rounded-xl border border-border bg-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Tạo yêu cầu rút tiền</h2>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${kycMeta.badgeClass}`}>
              {kycMeta.label}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="w-amount">Số tiền muốn rút (tối thiểu {formatVnd(data.minWithdraw)})</Label>
              <Input
                id="w-amount"
                type="number"
                min={data.minWithdraw}
                max={data.available}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="VD: 200000"
                className="min-h-[44px] tabular-price"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="w-bank">Ngân hàng</Label>
              <Input
                id="w-bank"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="VD: Vietcombank, MB Bank, ACB..."
                className="min-h-[44px]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="w-acc">Số tài khoản</Label>
              <Input
                id="w-acc"
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="Nhập số tài khoản nhận tiền"
                className="min-h-[44px] font-mono"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="w-name">Tên chủ tài khoản</Label>
              <Input
                id="w-name"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="NGUYEN VAN A"
                className="min-h-[44px] uppercase"
                required
              />
            </div>
          </div>
          <Button
            type="submit"
            disabled={submitting || remainingToday <= 0 || data.available < data.minWithdraw}
            className="min-h-[44px]"
          >
            {submitting ? 'Đang gửi yêu cầu...' : 'Gửi lệnh rút tiền'}
          </Button>
        </form>
      )}

      {/* Tabs */}
      <Tabs defaultValue="ledger">
        <TabsList>
          <TabsTrigger value="ledger">Biến động sổ cái ({data.transactions.length})</TabsTrigger>
          <TabsTrigger value="withdrawals">Lệnh rút tiền ({data.withdrawals.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="ledger" className="mt-3">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {data.transactions.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Chưa có giao dịch sổ cái nào.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.transactions.map((tx) => {
                  const isIncome =
                    (tx.account === 'SELLER_WALLET' || tx.account === 'BUYER_WALLET') &&
                    tx.credit > 0;
                  const amt = tx.credit > 0 ? tx.credit : tx.debit;
                  return (
                    <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            isIncome ? 'bg-accent text-primary' : 'bg-secondary text-muted-foreground'
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{tx.memo}</p>
                          <p className="text-xs text-muted-foreground">
                            {tx.txnGroup} · {formatDateTimeVN(tx.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-bold tabular-price ${
                          isIncome ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatVnd(amt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-3">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {data.withdrawals.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Bạn chưa tạo lệnh rút tiền nào.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.withdrawals.map((w) => {
                  const meta = WITHDRAW_STATUS_META[w.status] ?? {
                    label: w.status,
                    cls: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div>
                        <p className="font-semibold text-foreground tabular-price">
                          #{w.id} · {formatVnd(w.amount)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {w.bankName} · {w.bankAccount} · {w.accountName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateTimeVN(w.createdAt)}
                          {w.note ? ` · ${w.note}` : ''}
                        </p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.cls}`}>
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

