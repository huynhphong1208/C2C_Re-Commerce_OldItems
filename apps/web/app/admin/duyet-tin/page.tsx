'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import { api, apiFetchRaw } from '@/lib/api';
import type { ListingDetail } from '@/lib/catalog-api';
import { formatVnd } from '@/lib/format';
import { ConditionBadge } from '@/components/listing/ConditionBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PRESET_REASONS = [
  'Ảnh mờ, thiếu góc chụp hoặc không đủ 3 ảnh thật',
  'Nghi vấn hàng giả / hàng nhái không đúng cam kết',
  'Mô tả sơ sài hoặc tình trạng Khá (FAIR) thiếu ảnh lỗi',
  'Giá bán không hợp lý hoặc sai danh mục sản phẩm',
];

export default function AdminModerationPage() {
  const [statusFilter, setStatusFilter] = useState('PENDING_REVIEW');
  const [items, setItems] = useState<ListingDetail[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<ListingDetail | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ListingDetail | null>(null);
  const [reason, setReason] = useState(PRESET_REASONS[0]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (st: string) => {
    setLoading(true);
    try {
      const res = await apiFetchRaw<ListingDetail[]>(
        `/admin/listings?status=${st}&pageSize=30`,
      );
      setItems(Array.isArray(res.data) ? res.data : []);
      const meta = res.meta as { statusCounts?: Record<string, number> } | undefined;
      if (meta?.statusCounts) setCounts(meta.statusCounts);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(statusFilter);
  }, [statusFilter, load]);

  const handleApprove = async (id: number) => {
    setBusyId(id);
    try {
      await api.patch(`/admin/listings/${id}/approve`);
      setPreview(null);
      load(statusFilter);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || reason.trim().length < 5) return;
    setBusyId(rejectTarget.id);
    try {
      await api.patch(`/admin/listings/${rejectTarget.id}/reject`, {
        reason: reason.trim(),
      });
      setRejectTarget(null);
      setPreview(null);
      load(statusFilter);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Duyệt tin đăng
        </h1>
        <p className="text-sm text-muted-foreground">
          Kiểm duyệt hình ảnh, tình trạng và từ khóa cấm trước khi tin hiển thị trên storefront.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {['PENDING_REVIEW', 'ACTIVE', 'REJECTED', 'ALL'].map((st) => (
          <Button
            key={st}
            size="sm"
            variant={statusFilter === st ? 'default' : 'outline'}
            onClick={() => setStatusFilter(st)}
            className="rounded-full"
          >
            {st === 'PENDING_REVIEW'
              ? `Chờ duyệt (${counts.PENDING_REVIEW ?? 0})`
              : st === 'ACTIVE'
              ? `Đang bán (${counts.ACTIVE ?? 0})`
              : st === 'REJECTED'
              ? `Bị từ chối (${counts.REJECTED ?? 0})`
              : 'Tất cả'}
          </Button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sản phẩm</TableHead>
              <TableHead>Người bán</TableHead>
              <TableHead>Tình trạng</TableHead>
              <TableHead className="text-right">Giá</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                  Đang tải hàng đợi kiểm duyệt...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                  Không có tin đăng nào ở trạng thái này.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          item.images?.[0]?.url ??
                          'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg'
                        }
                        alt={item.title}
                        className="h-12 w-10 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <p className="line-clamp-1 font-medium text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.category?.name} · {item.images?.length ?? 0} ảnh
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {item.seller?.username ?? `#${item.sellerId}`}
                  </TableCell>
                  <TableCell>
                    <ConditionBadge grade={item.conditionGrade} />
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-price">
                    {formatVnd(item.price)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setPreview(item)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {item.status !== 'ACTIVE' && (
                        <Button
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => handleApprove(item.id)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Duyệt
                        </Button>
                      )}
                      {item.status !== 'REJECTED' && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busyId === item.id}
                          onClick={() => {
                            setRejectTarget(item);
                            setReason(PRESET_REASONS[0]);
                          }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Preview dialog */}
      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.title}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {preview.images?.map((img, i) => (
                  <div key={img.url + i} className="relative aspect-[4/5] overflow-hidden rounded-lg bg-secondary">
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                    {img.isDefect && (
                      <span className="absolute left-2 top-2 rounded bg-destructive px-2 py-0.5 text-[10px] font-semibold text-white">
                        Ảnh lỗi
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-sm text-foreground/90 whitespace-pre-line">{preview.description}</p>
              {preview.defectNote && (
                <p className="rounded bg-destructive/10 p-2 text-xs text-destructive">
                  Ghi chú lỗi: {preview.defectNote}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="destructive"
                  onClick={() => {
                    setRejectTarget(preview);
                    setReason(PRESET_REASONS[0]);
                  }}
                >
                  Từ chối
                </Button>
                <Button onClick={() => handleApprove(preview.id)}>
                  Duyệt hiển thị
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject reason dialog */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chọn lý do từ chối tin đăng</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {PRESET_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition ${
                  reason === r
                    ? 'border-destructive bg-destructive/10 text-destructive'
                    : 'border-border bg-card hover:border-foreground/40'
                }`}
              >
                {r}
              </button>
            ))}
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Hoặc nhập lý do cụ thể..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 5}
              onClick={handleReject}
            >
              Xác nhận từ chối
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
