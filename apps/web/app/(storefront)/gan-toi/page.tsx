'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import type { ListingDetail } from '@/lib/catalog-api';
import { ListingCard } from '@/components/listing/ListingCard';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const ListingsMapInner = dynamic(
  () => import('@/components/map/ListingsMapInner'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] items-center justify-center rounded-2xl border border-border bg-secondary text-sm text-muted-foreground md:h-[600px]">
        Đang tải bản đồ...
      </div>
    ),
  },
);

interface NearbyListing extends ListingDetail {
  distanceKm?: number | null;
}

const DEFAULT_CENTER = { lat: 10.7769, lng: 106.7009 }; // Quận 1, TP.HCM

export default function NearbyPage() {
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [radiusKm, setRadiusKm] = useState(10);
  const [items, setItems] = useState<NearbyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);

  const load = useCallback(async (lat: number, lng: number, radius: number) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/listings?lat=${lat}&lng=${lng}&radius=${radius}&sort=nearest&pageSize=30`,
      );
      if (!res.ok) {
        setItems([]);
        return;
      }
      const json = await res.json();
      setItems(Array.isArray(json.data) ? json.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      load(center.lat, center.lng, radiusKm);
    }, 250);
    return () => clearTimeout(t);
  }, [center, radiusKm, load]);

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const ListBlock = loading ? (
    <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
      Đang tìm sản phẩm gần bạn...
    </div>
  ) : items.length === 0 ? (
    <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
      Không có sản phẩm nào trong bán kính {radiusKm} km. Thử tăng bán kính tìm kiếm.
    </div>
  ) : (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5">
      {items.map((item) => (
        <div key={item.id} className="space-y-1">
          <ListingCard
            listing={{
              id: item.id,
              slug: item.slug,
              title: item.title,
              price: item.price,
              originalPrice: item.originalPrice,
              conditionGrade: item.conditionGrade,
              size: item.size,
              province:
                item.distanceKm != null
                  ? `Cách bạn ~${item.distanceKm} km`
                  : item.province,
              imageUrl:
                item.images?.[0]?.url ??
                'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg',
            }}
          />
        </div>
      ))}
    </div>
  );

  return (
    <div className="container space-y-5 py-6 md:py-8">
      <div className="flex flex-col gap-4 border-b border-border pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Đồ cũ gần tôi
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            Tìm thấy {items.length} sản phẩm trong bán kính{' '}
            <strong className="text-foreground tabular-price">{radiusKm} km</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex w-52 items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground">1km</span>
            <Slider
              min={1}
              max={20}
              step={1}
              value={[radiusKm]}
              onValueChange={(v) => setRadiusKm(v[0] ?? 10)}
            />
            <span className="text-xs font-medium text-muted-foreground">20km</span>
          </div>
          <Button variant="outline" size="sm" disabled={locating} onClick={handleLocate}>
            <LocateFixed className="mr-1.5 h-4 w-4" />
            {locating ? 'Đang định vị...' : 'Vị trí của tôi'}
          </Button>
        </div>
      </div>

      {/* Desktop split view */}
      <div className="hidden gap-6 md:grid md:grid-cols-12">
        <div className="md:col-span-7">
          <ListingsMapInner
            centerLat={center.lat}
            centerLng={center.lng}
            radiusKm={radiusKm}
            listings={items}
          />
        </div>
        <div className="max-h-[600px] overflow-y-auto pr-1 md:col-span-5">
          {ListBlock}
        </div>
      </div>

      {/* Mobile tabs */}
      <div className="md:hidden">
        <Tabs defaultValue="list" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="list">Danh sách ({items.length})</TabsTrigger>
            <TabsTrigger value="map">Bản đồ</TabsTrigger>
          </TabsList>
          <TabsContent value="list">{ListBlock}</TabsContent>
          <TabsContent value="map">
            <ListingsMapInner
              centerLat={center.lat}
              centerLng={center.lng}
              radiusKm={radiusKm}
              listings={items}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
