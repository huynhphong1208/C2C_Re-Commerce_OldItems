'use client';

import {
  AlertTriangle,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { KYC_STATUS_LABELS, type KycStatus } from '@reloop/shared';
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
import { api, ApiRequestError } from '@/lib/api';
import { formatVnd } from '@/lib/order-types';

interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  username: string;
  phone: string | null;
  kycStatus: KycStatus;
  role: string;
  province: string | null;
  reputationScore: number;
  riskFlag: boolean;
  isLocked: boolean;
  disputesLost: number;
  wallet: { available: number; pending: number } | null;
  _count: { sellerOrders: number; buyerOrders: number };
  latestKycSubmission: {
    idNumberMasked?: string;
    fullNameOnId?: string;
    frontImageUrl?: string;
    backImageUrl?: string | null;
  } | null;
}

export default function AdminUsersPage() {
  const [filterMode, setFilterMode] = useState<'ALL' | 'KYC_PENDING' | 'RISK' | 'LOCKED'>('ALL');
  const [q, setQ] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [items, setItems] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [kycUser, setKycUser] = useState<AdminUserRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '30' });
      if (searchTerm.trim()) params.set('q', searchTerm.trim());
      if (filterMode === 'KYC_PENDING') params.set('kycStatus', 'PENDING');
      if (filterMode === 'RISK') params.set('riskFlag', 'true');
      if (filterMode === 'LOCKED') params.set('isLocked', 'true');
      const res = await api.get<{ items: AdminUserRow[] }>(`/admin/users?${params.toString()}`);
      setItems(res.items);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được danh sách người dùng');
    } finally {
      setLoading(false);
    }
  }, [filterMode, searchTerm]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleReviewKyc = async (userId: number, status: 'VERIFIED' | 'REJECTED') => {
    setBusyId(userId);
    try {
      await api.patch(`/admin/users/${userId}/kyc`, { status });
      toast.success(status === 'VERIFIED' ? 'Đã duyệt eKYC thành công' : 'Đã từ chối hồ sơ eKYC');
      setKycUser(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Cập nhật eKYC thất bại');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLock = async (u: AdminUserRow) => {
    setBusyId(u.id);
    try {
      await api.patch(`/admin/users/${u.id}/lock`, { isLocked: !u.isLocked });
      toast.success(!u.isLocked ? `Đã khóa tài khoản ${u.email}` : `Đã mở khóa ${u.email}`);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Thao tác thất bại');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Người dùng & eKYC
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Duyệt định danh eKYC, theo dõi người bán có cờ rủi ro và khóa tài khoản vi phạm.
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
              placeholder="Tìm tên, email, username..."
              className="min-h-[44px] pl-9"
            />
          </div>
          <Button type="submit" variant="outline" className="min-h-[44px]">
            Tìm
          </Button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'ALL', label: 'Tất cả' },
          { key: 'KYC_PENDING', label: 'Chờ duyệt eKYC' },
          { key: 'RISK', label: 'Cờ rủi ro' },
          { key: 'LOCKED', label: 'Đang bị khóa' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilterMode(f.key as typeof filterMode)}
            className={`min-h-[40px] rounded-full border px-3.5 text-sm font-medium transition ${
              filterMode === f.key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:border-primary/50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">Không tìm thấy người dùng.</p>
        ) : (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Tài khoản</th>
                <th className="px-4 py-3">eKYC</th>
                <th className="px-4 py-3">Uy tín / Rủi ro</th>
                <th className="px-4 py-3">Số dư ví</th>
                <th className="px-4 py-3">Đơn (Mua/Bán)</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((u) => {
                const km = KYC_STATUS_LABELS[u.kycStatus];
                return (
                  <tr key={u.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-foreground">
                        {u.fullName}{' '}
                        {u.isLocked && (
                          <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            Đã khóa
                          </span>
                        )}
                      </p>
                      <p className="text-muted-foreground">{u.email} · @{u.username}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${km.badgeClass}`}>
                        {km.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium tabular-price">{u.reputationScore.toFixed(2)}★ (thua {u.disputesLost})</p>
                      {u.riskFlag && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          <AlertTriangle className="h-3 w-3" /> Risk Flag
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-price">
                      <p className="font-semibold text-primary">{formatVnd(u.wallet?.available ?? 0)}</p>
                      <p className="text-muted-foreground">Chờ: {formatVnd(u.wallet?.pending ?? 0)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-price">
                      {u._count.buyerOrders} / {u._count.sellerOrders}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        {(u.kycStatus === 'PENDING' || u.latestKycSubmission) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setKycUser(u)}
                            className="min-h-[36px]"
                          >
                            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                            Xem eKYC
                          </Button>
                        )}
                        {u.role !== 'ADMIN' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => void handleToggleLock(u)}
                            className={`min-h-[36px] ${
                              u.isLocked ? 'border-primary/40 text-primary' : 'border-red-200 text-red-700'
                            }`}
                          >
                            {u.isLocked ? (
                              <>
                                <Unlock className="mr-1 h-3.5 w-3.5" /> Mở khóa
                              </>
                            ) : (
                              <>
                                <Lock className="mr-1 h-3.5 w-3.5" /> Khóa
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* eKYC Review Modal */}
      <Dialog open={Boolean(kycUser)} onOpenChange={(o) => !o && setKycUser(null)}>
        <DialogContent className="max-w-lg">
          {kycUser && (
            <>
              <DialogHeader>
                <DialogTitle>Xét duyệt eKYC — {kycUser.fullName}</DialogTitle>
                <DialogDescription>{kycUser.email}</DialogDescription>
              </DialogHeader>
              {kycUser.latestKycSubmission ? (
                <div className="space-y-3 text-sm">
                  <p>
                    Họ tên trên CCCD:{' '}
                    <strong>{kycUser.latestKycSubmission.fullNameOnId || '—'}</strong>
                  </p>
                  <p>
                    Số CCCD (đã che):{' '}
                    <strong className="font-mono">{kycUser.latestKycSubmission.idNumberMasked || '—'}</strong>
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {kycUser.latestKycSubmission.frontImageUrl && (
                      <a
                        href={kycUser.latestKycSubmission.frontImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="overflow-hidden rounded-lg border border-border"
                      >
                        <img
                          src={kycUser.latestKycSubmission.frontImageUrl}
                          alt="Mặt trước CCCD"
                          className="h-36 w-full object-cover"
                        />
                      </a>
                    )}
                    {kycUser.latestKycSubmission.backImageUrl && (
                      <a
                        href={kycUser.latestKycSubmission.backImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="overflow-hidden rounded-lg border border-border"
                      >
                        <img
                          src={kycUser.latestKycSubmission.backImageUrl}
                          alt="Mặt sau CCCD"
                          className="h-36 w-full object-cover"
                        />
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Không tìm thấy ảnh hồ sơ eKYC.</p>
              )}
              <DialogFooter>
                <Button
                  variant="destructive"
                  disabled={busyId === kycUser.id}
                  onClick={() => void handleReviewKyc(kycUser.id, 'REJECTED')}
                >
                  Từ chối
                </Button>
                <Button
                  disabled={busyId === kycUser.id}
                  onClick={() => void handleReviewKyc(kycUser.id, 'VERIFIED')}
                >
                  Duyệt Verified
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

