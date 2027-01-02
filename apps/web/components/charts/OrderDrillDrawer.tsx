'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Download, ExternalLink, QrCode } from 'lucide-react';
import { ORDER_STATUS_LABELS, OrderStatus } from '@reloop/shared';
import { apiFetchRaw } from '@/lib/api';
import {
  UTM_LABELS,
  buildAnalyticsQuery,
  exportToCsv,
  useDashboardStore,
} from '@/lib/analytics-store';
import { formatVnd } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

export interface DrillOrderRow {
  id: number;
  code: string;
  status: OrderStatus;
  subtotal: number;
  total: number;
  province: string;
  utmSource: string;
  createdAt: string;
  buyer: string;
  seller: string;
}

export interface OrderDrillTarget {
  title: string;
  description?: string;
  sellerId?: number;
  status?: string;
}

interface OrderDrillDrawerProps {
  target: OrderDrillTarget | null;
  onClose: () => void;
}

export function OrderDrillDrawer({ target, onClose }: OrderDrillDrawerProps) {
  const filter = useDashboardStore((s) => s.filter);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setPage(1);
  }, [target?.sellerId, target?.status, filter]);

  const query = target
    ? `/admin/analytics/drill/orders${buildAnalyticsQuery(filter, {
        sellerId: target.sellerId,
        status: target.status,
        page,
        pageSize,
      })}`
    : null;

  const { data, isLoading } = useSWR(query, (url: string) =>
    apiFetchRaw<DrillOrderRow[]>(url),
  );

  const rows = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleExport = () => {
    exportToCsv(
      `don-hang-drilldown-p${page}.csv`,
      [
        { header: 'Mã đơn', accessor: (r) => r.code },
        { header: 'Trạng thái', accessor: (r) => ORDER_STATUS_LABELS[r.status]?.label ?? r.status },
        { header: 'Người mua', accessor: (r) => r.buyer },
        { header: 'Người bán', accessor: (r) => r.seller },
        { header: 'Tỉnh/TP', accessor: (r) => r.province },
        { header: 'Kênh UTM', accessor: (r) => r.utmSource },
        { header: 'Tiền hàng (VND)', accessor: (r) => r.subtotal },
        { header: 'Tổng đơn (VND)', accessor: (r) => r.total },
        { header: 'Ngày tạo', accessor: (r) => new Date(r.createdAt).toLocaleString('vi-VN') },
      ],
      rows,
    );
  };

  return (
    <Sheet open={!!target} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader className="pb-4">
          <div className="flex items-start justify-between gap-2 pr-6">
            <div>
              <SheetTitle>{target?.title ?? 'Danh sách đơn hàng'}</SheetTitle>
              <SheetDescription>
                {target?.description ??
                  `Tổng cộng ${total.toLocaleString('vi-VN')} đơn khớp bộ lọc hiện tại.`}
              </SheetDescription>
            </div>
            {rows.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs"
                onClick={handleExport}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
          </div>
        </SheetHeader>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
            Không có đơn hàng nào khớp điều kiện.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Người mua / bán</TableHead>
                    <TableHead>Tỉnh · Kênh</TableHead>
                    <TableHead className="text-right">Giá trị</TableHead>
                    <TableHead className="text-right">Xem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const meta = ORDER_STATUS_LABELS[r.status];
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="whitespace-nowrap font-mono text-xs font-medium">
                          <div>{r.code}</div>
                          <div className="text-[11px] font-normal text-muted-foreground">
                            {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`whitespace-nowrap text-[11px] ${meta?.badgeClass ?? ''}`}
                          >
                            {meta?.label ?? r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>Mua: @{r.buyer}</div>
                          <div className="text-muted-foreground">Bán: @{r.seller}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{r.province}</div>
                          <div className="text-muted-foreground">
                            {UTM_LABELS[r.utmSource] ?? r.utmSource}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs font-semibold">
                          <div>{formatVnd(r.subtotal)}</div>
                          <div className="font-normal text-muted-foreground">
                            Tổng: {formatVnd(r.total)}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          <div className="flex justify-end gap-1">
                            <Button asChild size="sm" variant="ghost" className="h-7 px-2">
                              <Link
                                href={`/tai-khoan/don-mua/${r.code}`}
                                title="Xem chi tiết đơn hàng"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                            <Button asChild size="sm" variant="ghost" className="h-7 px-2">
                              <Link
                                href={`/verify/${r.code}`}
                                title="Xem biên nhận QR"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {page} / {totalPages} ({total.toLocaleString('vi-VN')} đơn)
              </span>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </Button>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
