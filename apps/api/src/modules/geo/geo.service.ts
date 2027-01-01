import { Injectable, BadRequestException } from '@nestjs/common';
import { PROVINCES } from '@reloop/shared';

export interface GeoSearchItem {
  lat: number;
  lng: number;
  displayName: string;
  province: string;
}

export interface GeoReverseResult {
  lat: number;
  lng: number;
  address: string;
  province: string;
}

function normalizeProvinceName(raw?: string): string {
  if (!raw) return 'TP. Hồ Chí Minh';
  const cleaned = raw
    .replace(/^(Thành phố|Tỉnh|TP\.)\s*/i, '')
    .trim()
    .toLowerCase();

  const exact = PROVINCES.find((p) => {
    const pClean = p.name
      .replace(/^(Thành phố|Tỉnh|TP\.)\s*/i, '')
      .trim()
      .toLowerCase();
    return pClean === cleaned || pClean.includes(cleaned) || cleaned.includes(pClean);
  });

  if (exact) return exact.name;
  if (cleaned.includes('hồ chí minh') || cleaned.includes('ho chi minh') || cleaned === 'hcm') {
    return PROVINCES.find((p) => p.name.includes('Hồ Chí Minh'))?.name ?? 'TP. Hồ Chí Minh';
  }
  if (cleaned.includes('hà nội') || cleaned.includes('ha noi')) {
    return PROVINCES.find((p) => p.name.includes('Hà Nội'))?.name ?? 'Hà Nội';
  }
  if (cleaned.includes('đà nẵng') || cleaned.includes('da nang')) {
    return PROVINCES.find((p) => p.name.includes('Đà Nẵng'))?.name ?? 'Đà Nẵng';
  }
  return raw;
}

@Injectable()
export class GeoService {
  private readonly cache = new Map<string, { value: unknown; exp: number }>();
  private lastCallMs = 0;

  private async throttledFetch(url: string): Promise<Response> {
    const now = Date.now();
    const wait = Math.max(0, 1050 - (now - this.lastCallMs));
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait));
    }
    this.lastCallMs = Date.now();
    return fetch(url, {
      headers: {
        'User-Agent': 'ReLoop-C2C-Marketplace/1.0 (student-project@reloop.vn)',
        'Accept-Language': 'vi,en;q=0.8',
      },
    });
  }

  private getCached<T>(key: string): T | null {
    const hit = this.cache.get(key);
    if (!hit) return null;
    if (hit.exp < Date.now()) {
      this.cache.delete(key);
      return null;
    }
    return hit.value as T;
  }

  private setCached(key: string, value: unknown, ttlMs = 30 * 60 * 1000) {
    if (this.cache.size > 500) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(key, { value, exp: Date.now() + ttlMs });
  }

  async search(q: string): Promise<{ data: GeoSearchItem[] }> {
    const trimmed = q.trim();
    if (!trimmed) {
      return { data: [] };
    }

    const cacheKey = `search:${trimmed.toLowerCase()}`;
    const cached = this.getCached<GeoSearchItem[]>(cacheKey);
    if (cached) return { data: cached };

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=vn&limit=5&q=${encodeURIComponent(trimmed)}`;
    const res = await this.throttledFetch(url);
    if (!res.ok) {
      return { data: [] };
    }

    const rows = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
      address?: { state?: string; city?: string; province?: string };
    }>;

    const mapped: GeoSearchItem[] = rows.map((r) => ({
      lat: Number(r.lat),
      lng: Number(r.lon),
      displayName: r.display_name,
      province: normalizeProvinceName(
        r.address?.city ?? r.address?.state ?? r.address?.province,
      ),
    }));

    this.setCached(cacheKey, mapped);
    return { data: mapped };
  }

  async reverse(lat: number, lng: number): Promise<{ data: GeoReverseResult }> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new BadRequestException({
        code: 'INVALID_COORDS',
        message: 'Tọa độ lat/lng không hợp lệ',
      });
    }

    const key = `rev:${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = this.getCached<GeoReverseResult>(key);
    if (cached) return { data: cached };

    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`;
    const res = await this.throttledFetch(url);
    if (!res.ok) {
      return {
        data: {
          lat,
          lng,
          address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          province: 'TP. Hồ Chí Minh',
        },
      };
    }

    const json = (await res.json()) as {
      display_name?: string;
      address?: { state?: string; city?: string; province?: string };
    };

    const result: GeoReverseResult = {
      lat,
      lng,
      address: json.display_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      province: normalizeProvinceName(
        json.address?.city ?? json.address?.state ?? json.address?.province,
      ),
    };

    this.setCached(key, result);
    return { data: result };
  }
}
