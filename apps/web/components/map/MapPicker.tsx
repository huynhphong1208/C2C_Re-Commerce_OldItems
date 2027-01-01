'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const MapPickerInner = dynamic(() => import('./MapPickerInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[280px] w-full items-center justify-center rounded-xl border border-border bg-secondary text-sm text-muted-foreground">
      Đang tải bản đồ...
    </div>
  ),
});

export interface MapPickerValue {
  lat: number;
  lng: number;
  address: string;
  province: string;
}

interface GeoSuggestion {
  lat: number;
  lng: number;
  displayName: string;
  province: string;
}

interface MapPickerProps {
  value?: Partial<MapPickerValue>;
  onChange: (val: MapPickerValue) => void;
  height?: number;
}

const DEFAULT_LAT = 10.7769;
const DEFAULT_LNG = 106.7009;

export function MapPicker({ value, onChange, height = 280 }: MapPickerProps) {
  const [lat, setLat] = useState(value?.lat ?? DEFAULT_LAT);
  const [lng, setLng] = useState(value?.lng ?? DEFAULT_LNG);
  const [query, setQuery] = useState(value?.address ?? '');
  const [suggestions, setSuggestions] = useState<GeoSuggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof value?.lat === 'number' && typeof value?.lng === 'number') {
      setLat(value.lat);
      setLng(value.lng);
    }
  }, [value?.lat, value?.lng]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (val.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/geo/search?q=${encodeURIComponent(val.trim())}`,
        );
        if (!res.ok) return;
        const json = await res.json();
        setSuggestions(Array.isArray(json.data) ? json.data : []);
      } catch {
        setSuggestions([]);
      }
    }, 500);
  };

  const reverseAndEmit = async (nextLat: number, nextLng: number) => {
    setLat(nextLat);
    setLng(nextLng);
    try {
      const res = await fetch(`/api/v1/geo/reverse?lat=${nextLat}&lng=${nextLng}`);
      if (res.ok) {
        const json = await res.json();
        const data = json.data as { address: string; province: string };
        setQuery(data.address);
        onChange({
          lat: nextLat,
          lng: nextLng,
          address: data.address,
          province: data.province,
        });
        return;
      }
    } catch {
      // fallback below
    }
    onChange({
      lat: nextLat,
      lng: nextLng,
      address: `${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`,
      province: value?.province ?? 'TP. Hồ Chí Minh',
    });
  };

  const handleSelectSuggestion = (s: GeoSuggestion) => {
    setSuggestions([]);
    setLat(s.lat);
    setLng(s.lng);
    setQuery(s.displayName);
    onChange({
      lat: s.lat,
      lng: s.lng,
      address: s.displayName,
      province: s.province,
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        reverseAndEmit(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Tìm địa chỉ đường, phường, quận..."
            className="pl-9"
          />
          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-[1000] mt-1 overflow-hidden rounded-xl border border-border bg-card shadow-card-hover">
              {suggestions.map((s) => (
                <button
                  key={`${s.lat}-${s.lng}`}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="flex w-full items-start gap-2 border-b border-border/60 px-3 py-2 text-left text-xs transition last:border-b-0 hover:bg-secondary"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="line-clamp-2 text-foreground">{s.displayName}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={locating}
          onClick={handleUseMyLocation}
          className="shrink-0"
        >
          <LocateFixed className="mr-1.5 h-4 w-4" />
          {locating ? 'Đang định vị...' : 'Vị trí của tôi'}
        </Button>
      </div>

      <MapPickerInner
        lat={lat}
        lng={lng}
        height={height}
        onPick={(nextLat, nextLng) => reverseAndEmit(nextLat, nextLng)}
      />

      <p className="text-[11px] text-muted-foreground tabular-price">
        Bấm hoặc kéo ghim để chỉnh vị trí chính xác · Tọa độ: {lat.toFixed(5)}, {lng.toFixed(5)}
      </p>
    </div>
  );
}
