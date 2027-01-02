'use client';

import { Eye, Loader2, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, ApiRequestError } from '@/lib/api';
import { formatDateTimeVN } from '@/lib/order-types';

interface AuditRow {
  id: number;
  actorId: number | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
  actor: { id: number; email: string; fullName: string } | null;
}

interface LoginRow {
  id: number;
  userId: number | null;
  email: string;
  ip: string;
  userAgent: string | null;
  success: boolean;
  reason: string | null;
  createdAt: string;
}

export default function AdminLogsPage() {
  const [auditItems, setAuditItems] = useState<AuditRow[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [auditQ, setAuditQ] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [selectedAudit, setSelectedAudit] = useState<AuditRow | null>(null);

  const [loginItems, setLoginItems] = useState<LoginRow[]>([]);
  const [loginSuccess, setLoginSuccess] = useState('ALL');
  const [loginIp, setLoginIp] = useState('');
  const [loadingLogin, setLoadingLogin] = useState(true);

  const loadAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const p = new URLSearchParams({ limit: '40' });
      if (actionFilter !== 'ALL') p.set('action', actionFilter);
      if (auditQ.trim()) p.set('q', auditQ.trim());
      const res = await api.get<{ items: AuditRow[]; actions: string[] }>(
        `/admin/audit-logs?${p.toString()}`,
      );
      setAuditItems(res.items);
      setActions(res.actions);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được audit logs');
    } finally {
      setLoadingAudit(false);
    }
  }, [actionFilter, auditQ]);

  const loadLogin = useCallback(async () => {
    setLoadingLogin(true);
    try {
      const p = new URLSearchParams({ limit: '40' });
      if (loginSuccess === 'TRUE') p.set('success', 'true');
      if (loginSuccess === 'FALSE') p.set('success', 'false');
      if (loginIp.trim()) p.set('ip', loginIp.trim());
      const res = await api.get<{ items: LoginRow[] }>(`/admin/login-logs?${p.toString()}`);
      setLoginItems(res.items);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không tải được login logs');
    } finally {
      setLoadingLogin(false);
    }
  }, [loginSuccess, loginIp]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  useEffect(() => {
    void loadLogin();
  }, [loadLogin]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Nhật ký Audit & Đăng nhập
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Giám sát toàn bộ thao tác nhạy cảm của quản trị viên, đối soát sổ cái và đăng nhập bất thường.
        </p>
      </div>

      <Tabs defaultValue="audit">
        <TabsList>
          <TabsTrigger value="audit">Nhật ký Audit</TabsTrigger>
          <TabsTrigger value="login">Nhật ký Đăng nhập</TabsTrigger>
        </TabsList>

        <TabsContent value="audit" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-3">
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="min-h-[44px] w-56 bg-card">
                <SelectValue placeholder="Lọc theo hành động" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả hành động</SelectItem>
                {actions.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={auditQ}
                onChange={(e) => setAuditQ(e.target.value)}
                placeholder="Lọc theo IP hoặc entityId..."
                className="min-h-[44px] bg-card pl-9"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            {loadingAudit ? (
              <div className="flex justify-center py-14">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-b border-border bg-muted/40 font-semibold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Hành động</th>
                    <th className="px-4 py-3">Thực thể</th>
                    <th className="px-4 py-3">Người thực hiện</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3 text-right">Dữ liệu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {auditItems.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 tabular-price whitespace-nowrap">{formatDateTimeVN(row.createdAt)}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{row.action}</td>
                      <td className="px-4 py-3">{row.entity} {row.entityId ? `#${row.entityId}` : ''}</td>
                      <td className="px-4 py-3">{row.actor ? `${row.actor.fullName} (${row.actor.email})` : 'SYSTEM'}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{row.ip || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedAudit(row)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="login" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-3">
            <Select value={loginSuccess} onValueChange={setLoginSuccess}>
              <SelectTrigger className="min-h-[44px] w-48 bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả kết quả</SelectItem>
                <SelectItem value="TRUE">Thành công</SelectItem>
                <SelectItem value="FALSE">Thất bại / Bị khóa</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={loginIp}
                onChange={(e) => setLoginIp(e.target.value)}
                placeholder="Lọc theo địa chỉ IP..."
                className="min-h-[44px] bg-card pl-9 font-mono"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            {loadingLogin ? (
              <div className="flex justify-center py-14">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-border bg-muted/40 font-semibold uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">Kết quả</th>
                    <th className="px-4 py-3">Lý do</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loginItems.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 tabular-price whitespace-nowrap">{formatDateTimeVN(row.createdAt)}</td>
                      <td className="px-4 py-3 font-medium">{row.email}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{row.ip}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            row.success
                              ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                              : 'border-red-200 bg-red-100 text-red-800'
                          }`}
                        >
                          {row.success ? 'OK' : 'FAIL'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{row.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(selectedAudit)} onOpenChange={(o) => !o && setSelectedAudit(null)}>
        <DialogContent className="max-w-xl">
          {selectedAudit && (
            <>
              <DialogHeader>
                <DialogTitle>Chi tiết Audit #{selectedAudit.id} — {selectedAudit.action}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-muted-foreground">Before:</p>
                  <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-muted p-3 font-mono">
                    {JSON.stringify(selectedAudit.before ?? null, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-muted-foreground">After:</p>
                  <pre className="mt-1 max-h-56 overflow-auto rounded-lg bg-muted p-3 font-mono">
                    {JSON.stringify(selectedAudit.after ?? null, null, 2)}
                  </pre>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

