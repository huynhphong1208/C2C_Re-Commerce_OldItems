'use client';

import { Package, Search } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { OrderCountdown } from '@/components/order/OrderCountdown';
import { OrderStatusBadge } from '@/components/order/OrderStatusBadge';
import { api, ApiRequestError } from '@/lib/api';
import {
  formatDateTimeVN,
  formatVnd,
  type OrderSummaryView,
} from '@/lib/order-types';
import type { OrderStatus } from '@reloop/shared';

interface OrdersResponse {
  items: OrderSummaryView[];
  counts: Record<string, number>;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const BUYER_TABS: Array<{ key: string; label: string; status?: OrderStatus }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PAID_HELD', label: 'Đang ký quỹ', status: 'PAID_HELD' },
  { key: 'SHIPPED', label: 'Đang giao', status: 'SHIPPED' },
  { key: 'DELIVERED', label: 'Kiểm hàng 72h', status: 'DELIVERED' },
  { key: 'RELEASED', label: 'Hoàn tất', status: 'RELEASED' },
  { key: 'CANCELLED_REFUNDED', label: 'Đã hủy / Hoàn', status: 'CANCELLED_REFUNDED' },
];

export default function BuyerOrdersPage() {
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        role: 'buyer',
        page: String(page),
        limit: '10',
      });
      if (activeTab !== 'ALL') params.set('status', activeTab);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await api.get<OrdersResponse>(`/orders?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể tải danh sách đơn mua.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchQuery, page]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Đơn mua của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi hành trình giao hàng và trạng thái bảo vệ ký quỹ Escrow.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full gap-2 sm:w-72">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo mã đơn (RL...)"
              className="min-h-[44px] pl-9"
              aria-label="Tìm đơn hàng theo mã"
            />
          </div>
          <Button type="submit" variant="outline" className="min-h-[44px] shrink-0">
            Tìm
          </Button>
        </form>
      </div>

      <div
        className="flex gap-2 overflow-x-auto pb-1 scrollbar-none"
        role="tablist"
        aria-label="Lọc đơn mua theo trạng thái"
      >
        {BUYER_TABS.map((tab) => {
          const count = data?.counts?.[tab.key] ?? 0;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.key);
                setPage(1);
              }}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition ${
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-price ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-secondary text-muted-foreground'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-6 w-28 rounded-full" />
              </div>
              <div className="mt-4 flex gap-3">
                <Skeleton className="h-16 w-16 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-14 text-center">
          <Package
            className="mx-auto h-10 w-10 text-muted-foreground/70"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            Chưa có đơn hàng nào
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Khám phá đồ cũ chọn lọc với cơ chế bảo vệ tiền ký quỹ Escrow 72 giờ.
          </p>
          <Button asChild className="mt-5 min-h-[44px] rounded-xl">
            <Link href="/tim-kiem">Khám phá sản phẩm</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((order) => {
            const firstItem = order.items[0];
            const thumb = firstItem?.listing?.images?.[0]?.url;

            return (
              <Link
                key={order.id}
                href={`/tai-khoan/don-mua/${order.code}`}
                className="block rounded-xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-bold text-foreground tabular-price">
                      {order.code}
                    </span>
                    <span className="text-muted-foreground">
                      Shop: {order.seller.fullName}
                    </span>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {formatDateTimeVN(order.createdAt)}
                    </span>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <div className="mt-3 flex gap-3 sm:items-center">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={firstItem?.titleSnapshot || 'Sản phẩm'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Package className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {firstItem?.titleSnapshot || 'Sản phẩm'}
                    </p>
                    {order.items.length > 1 && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        và {order.items.length - 1} sản phẩm khác
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {order.status === 'PAID_HELD' && order.shipDeadline && (
                        <OrderCountdown
                          deadline={order.shipDeadline}
                          label="Hạn gửi hàng"
                          compact
                        />
                      )}
                      {order.status === 'DELIVERED' && order.inspectionDeadline && (
                        <OrderCountdown
                          deadline={order.inspectionDeadline}
                          label="Hạn kiểm hàng"
                          compact
                        />
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-xs text-muted-foreground">Tổng thanh toán</p>
                    <p className="mt-0.5 text-base font-bold text-primary tabular-price">
                      {formatVnd(order.total)}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}

          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted-foreground">
                Trang {data.meta.page} / {data.meta.totalPages} ({data.meta.total} đơn)
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px]"
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= data.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[40px]"
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

