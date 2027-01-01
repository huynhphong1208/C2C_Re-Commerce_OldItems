'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Clock, LocateFixed, Navigation, QrCode, Recycle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { RecyclePointItem } from '@/components/map/RecycleMapInner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const RecycleMapInner = dynamic(
  () => import('@/components/map/RecycleMapInner'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] items-center justify-center rounded-2xl border border-border bg-secondary text-sm text-muted-foreground md:h-[580px]">
        Đang tải bản đồ điểm tái chế...
      </div>
    ),
  },
);

const DEFAULT_CENTER = { lat: 10.7769, lng: 106.7009 };

export default function RecyclePointsPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [points, setPoints] = useState<RecyclePointItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkinTarget, setCheckinTarget] = useState<RecyclePointItem | null>(null);
  const [qrSecret, setQrSecret] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/recycle-points?lat=${lat}&lng=${lng}`);
      if (!res.ok) {
        setPoints([]);
        return;
      }
      const json = await res.json();
      setPoints(Array.isArray(json.data) ? json.data : []);
    } catch {
      setPoints([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(center.lat, center.lng);
  }, [center, load]);

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => toast.error('Không lấy được vị trí GPS'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleCheckin = async () => {
    if (!checkinTarget || !qrSecret.trim()) return;
    setBusy(true);
    try {
      const res = await api.post<{ pointsAwarded: number }>(
        `/recycle-points/${checkinTarget.id}/checkin`,
        {
          qrSecret: qrSecret.trim(),
          lat: center.lat,
          lng: center.lng,
        },
      );
      toast.success(`Check-in thành công! +${res.pointsAwarded} Điểm Xanh`);
      setCheckinTarget(null);
      setQrSecret('');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Check-in thất bại');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container space-y-5 py-6 md:py-8">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Bản đồ điểm tái chế
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {points.length} điểm thu gom quần áo cũ · Check-in QR nhận +30 Điểm Xanh (bán kính ≤ 200m).
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleLocate}>
          <LocateFixed className="mr-1.5 h-4 w-4" />
          Sắp xếp gần tôi
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-7">
          <RecycleMapInner
            centerLat={center.lat}
            centerLng={center.lng}
            points={points}
            onSelectPoint={(p) => setCenter({ lat: p.lat, lng: p.lng })}
          />
        </div>

        <div className="max-h-[580px] space-y-3 overflow-y-auto pr-1 md:col-span-5">
          {loading ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Đang tải điểm thu gom...
            </div>
          ) : points.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Chưa có dữ liệu điểm thu gom.
            </div>
          ) : (
            points.map((p) => (
              <div
                key={p.id}
                className="space-y-2 rounded-xl border border-border bg-card p-4 transition hover:border-primary"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCenter({ lat: p.lat, lng: p.lng })}
                    className="flex items-start gap-2 text-left"
                  >
                    <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.address}</p>
                    </div>
                  </button>
                  {p.distanceKm !== null && (
                    <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground tabular-price">
                      {p.distanceKm} km
                    </span>
                  )}
                </div>

                {p.openHours && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {p.openHours}
                  </p>
                )}

                {p.acceptedItems && (
                  <p className="text-xs text-foreground/80">
                    Nhận: {p.acceptedItems}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Navigation className="mr-1.5 h-3.5 w-3.5" />
                      Chỉ đường
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!isAuthenticated) {
                        router.push('/dang-nhap?next=%2Fdiem-tai-che');
                        return;
                      }
                      setCheckinTarget(p);
                      setQrSecret('');
                    }}
                  >
                    <QrCode className="mr-1.5 h-3.5 w-3.5" />
                    Check-in (+30đ)
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Check-in dialog */}
      <Dialog open={Boolean(checkinTarget)} onOpenChange={(o) => !o && setCheckinTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Check-in điểm tái chế</DialogTitle>
          </DialogHeader>
          {checkinTarget && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Điểm: <strong className="text-foreground">{checkinTarget.name}</strong>
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="qr-secret">Mã QR tại điểm thu gom</Label>
                <Input
                  id="qr-secret"
                  value={qrSecret}
                  onChange={(e) => setQrSecret(e.target.value)}
                  placeholder="Nhập mã trên standee QR tại điểm..."
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Hệ thống kiểm tra tọa độ GPS hiện tại phải cách điểm thu gom ≤ 200m (tối đa 1 lần/ngày/điểm).
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setCheckinTarget(null)}>
                  Hủy
                </Button>
                <Button disabled={busy || !qrSecret.trim()} onClick={handleCheckin}>
                  {busy ? 'Đang xác thực...' : 'Xác nhận check-in'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
