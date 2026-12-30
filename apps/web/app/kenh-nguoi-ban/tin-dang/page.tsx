'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EyeOff, Plus } from 'lucide-react';
import { api, apiFetchRaw } from '@/lib/api';
import type { ListingDetail } from '@/lib/catalog-api';
import { formatVnd } from '@/lib/format';
import { ConditionBadge } from '@/components/listing/ConditionBadge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { key: 'ACTIVE', label: 'Đang bán' },
  { key: 'DRAFT', label: 'Nháp' },
  { key: 'REJECTED', label: 'Bị từ chối' },
  { key: 'RESERVED', label: 'Đang giữ' },
  { key: 'SOLD', label: 'Đã bán' },
  { key: 'HIDDEN', label: 'Đã ẩn' },
];

export default function MyListingsPage() {
  const [status, setStatus] = useState('ALL');
  const [items, setItems] = useState<ListingDetail[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (st: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = st === 'ALL' ? '' : `?status=${st}`;
      const res = await apiFetchRaw<ListingDetail[]>(`/listings/mine${qs}`);
      setItems(Array.isArray(res.data) ? res.data : []);
      const meta = res.meta as { statusCounts?: Record<string, number> } | undefined;
      if (meta?.statusCounts) setCounts(meta.statusCounts);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Vui lòng đăng nhập để xem tin đăng.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(status);
  }, [status, load]);

  const handleHide = async (id: number) => {
    try {
      await api.delete(`/listings/${id}`);
      load(status);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể ẩn tin');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Quản lý tin đăng
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi trạng thái kiểm duyệt, lý do từ chối và cập nhật sản phẩm.
          </p>
        </div>
        <Button asChild className="rounded-full">
          <Link href="/kenh-nguoi-ban/dang-tin">
            <Plus className="mr-1.5 h-4 w-4" />
            Đăng tin mới
          </Link>
        </Button>
      </div>

      <Tabs value={status} onValueChange={setStatus}>
        <TabsList className="h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
          {STATUS_TABS.map((t) => (
            <TabsTrigger
              key={t.key}
              value={t.key}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t.label}
              {t.key !== 'ALL' && counts[t.key] ? ` (${counts[t.key]})` : ''}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Đang tải danh sách tin đăng...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
          Chưa có tin đăng nào ở trạng thái này.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center"
            >
              <img
                src={
                  item.images?.[0]?.url ??
                  'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg'
                }
                alt={item.title}
                className="h-24 w-20 shrink-0 rounded-lg bg-secondary object-cover"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/san-pham/${item.slug}`}
                    className="truncate text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {item.title}
                  </Link>
                  <ConditionBadge grade={item.conditionGrade} />
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                    {item.status}
                  </span>
                </div>
                <p className="text-sm font-bold text-primary tabular-price">
                  {formatVnd(item.price)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.category?.name} · Lượt xem: {item.viewCount}
                </p>
                {item.rejectReason && (
                  <p className="rounded-md bg-destructive/10 px-2.5 py-1 text-xs text-destructive">
                    Lý do từ chối: {item.rejectReason}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                {item.status !== 'HIDDEN' && item.status !== 'SOLD' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleHide(item.id)}
                  >
                    <EyeOff className="mr-1 h-3.5 w-3.5" />
                    Ẩn tin
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
