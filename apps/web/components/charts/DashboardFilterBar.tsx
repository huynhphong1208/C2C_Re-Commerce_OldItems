'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef } from 'react';
import useSWR from 'swr';
import { Calendar, Filter, RotateCcw, X } from 'lucide-react';
import { api } from '@/lib/api';
import {
  AnalyticsMeta,
  UTM_LABELS,
  buildAnalyticsQuery,
  parseFilterFromSearchParams,
  shiftIsoDate,
  useDashboardStore,
} from '@/lib/analytics-store';
import { CONDITION_META, ConditionGrade } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const PRESETS = [
  { label: '7 ngày', days: 6 },
  { label: '30 ngày', days: 29 },
  { label: '90 ngày', days: 89 },
  { label: '6 tháng', days: 180 },
] as const;

const DASHBOARD_TABS = [
  { label: 'Tổng quan & Tăng trưởng', href: '/admin/dashboard/tong-quan' },
  { label: 'Giám sát Escrow & SLA', href: '/admin/dashboard/escrow' },
  { label: 'An toàn vận hành', href: '/admin/dashboard/an-toan' },
] as const;

export function DashboardFilterBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { filter, initialized, setFilter, replaceFilter, resetFilter } =
    useDashboardStore();

  const { data: meta } = useSWR<AnalyticsMeta>(
    '/admin/analytics/meta',
    (url: string) => api.get<AnalyticsMeta>(url),
    { revalidateOnFocus: false },
  );

  // Anchor mốc "đến ngày" = ngày cuối cùng có dữ liệu (seed tới 2026-12-28) hoặc hôm nay
  const anchorEnd = useMemo(() => {
    return meta?.maxDate || new Date().toISOString().slice(0, 10);
  }, [meta?.maxDate]);

  const defaultRange = useMemo(() => {
    const to = anchorEnd;
    const from =
      meta?.minDate && meta.minDate > shiftIsoDate(to, -180)
        ? meta.minDate
        : shiftIsoDate(to, -180);
    return { from, to };
  }, [anchorEnd, meta?.minDate]);

  // 1. Đọc query URL vào store lần đầu tiên
  const urlSyncedRef = useRef(false);
  useEffect(() => {
    if (urlSyncedRef.current) return;
    const parsed = parseFilterFromSearchParams(
      new URLSearchParams(searchParams.toString()),
    );
    if (Object.keys(parsed).length > 0) {
      replaceFilter(parsed);
      urlSyncedRef.current = true;
    } else if (meta) {
      replaceFilter(defaultRange);
      urlSyncedRef.current = true;
    }
  }, [searchParams, meta, defaultRange, replaceFilter]);

  // 2. Đồng bộ store ngược lên URL query (không reload trang)
  useEffect(() => {
    if (!initialized) return;
    const nextQs = buildAnalyticsQuery(filter);
    const curQs = searchParams.toString() ? `?${searchParams.toString()}` : '';
    if (nextQs !== curQs) {
      router.replace(`${pathname}${nextQs}`, { scroll: false });
    }
  }, [filter, initialized, pathname, router, searchParams]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of meta?.categories ?? []) {
      map.set(c.id, c.name);
    }
    return map;
  }, [meta?.categories]);

  const activePresetDays = useMemo(() => {
    if (!filter.from || !filter.to || filter.to !== anchorEnd) return null;
    for (const p of PRESETS) {
      if (filter.from === shiftIsoDate(anchorEnd, -p.days)) return p.days;
    }
    if (filter.from === defaultRange.from && filter.to === defaultRange.to) {
      return 180;
    }
    return null;
  }, [filter.from, filter.to, anchorEnd, defaultRange]);

  const activeChips: Array<{ key: string; label: string; onClear: () => void }> =
    [];
  if (filter.province) {
    activeChips.push({
      key: 'province',
      label: `Tỉnh/TP: ${filter.province}`,
      onClear: () => setFilter({ province: undefined }),
    });
  }
  if (filter.utmSource) {
    activeChips.push({
      key: 'utmSource',
      label: `Kênh: ${UTM_LABELS[filter.utmSource] ?? filter.utmSource}`,
      onClear: () => setFilter({ utmSource: undefined }),
    });
  }
  if (filter.categoryId) {
    activeChips.push({
      key: 'categoryId',
      label: `Danh mục: ${categoryNameMap.get(filter.categoryId) ?? `#${filter.categoryId}`}`,
      onClear: () => setFilter({ categoryId: undefined }),
    });
  }
  if (filter.condition) {
    const cMeta = CONDITION_META[filter.condition as ConditionGrade];
    activeChips.push({
      key: 'condition',
      label: `Tình trạng: ${cMeta?.label ?? filter.condition}`,
      onClear: () => setFilter({ condition: undefined }),
    });
  }

  const currentQuery = buildAnalyticsQuery(filter);

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3.5 shadow-sm">
      {/* Tabs điều hướng 3 trang dashboard (giữ nguyên filter khi chuyển tab) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {DASHBOARD_TABS.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={`${tab.href}${currentQuery}`}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {PRESETS.map((p) => {
            const isSelected = activePresetDays === p.days;
            return (
              <Button
                key={p.days}
                type="button"
                variant={isSelected ? 'default' : 'outline'}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  const from =
                    p.days === 180
                      ? defaultRange.from
                      : shiftIsoDate(anchorEnd, -p.days);
                  setFilter({ from, to: anchorEnd });
                }}
              >
                {p.label}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Bộ lọc chi tiết */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="flex items-center gap-1.5 lg:col-span-2">
          <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            type="date"
            aria-label="Từ ngày"
            value={filter.from ?? ''}
            onChange={(e) => setFilter({ from: e.target.value || undefined })}
            className="h-8 text-xs"
          />
          <span className="text-xs text-muted-foreground">→</span>
          <Input
            type="date"
            aria-label="Đến ngày"
            value={filter.to ?? ''}
            onChange={(e) => setFilter({ to: e.target.value || undefined })}
            className="h-8 text-xs"
          />
        </div>

        <Select
          value={filter.categoryId ? String(filter.categoryId) : 'ALL'}
          onValueChange={(v) =>
            setFilter({ categoryId: v === 'ALL' ? undefined : Number(v) })
          }
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Tất cả danh mục" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả danh mục</SelectItem>
            {(meta?.categories ?? []).map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.parentId ? `↳ ${c.name}` : c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filter.utmSource ?? 'ALL'}
          onValueChange={(v) =>
            setFilter({ utmSource: v === 'ALL' ? undefined : v })
          }
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Tất cả kênh UTM" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả kênh UTM</SelectItem>
            {(
              meta?.utmSources ?? [
                'facebook',
                'tiktok',
                'google',
                'direct',
                'email',
                'referral',
              ]
            ).map((src) => (
              <SelectItem key={src} value={src}>
                {UTM_LABELS[src] ?? src}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filter.condition ?? 'ALL'}
          onValueChange={(v) =>
            setFilter({ condition: v === 'ALL' ? undefined : v })
          }
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Tất cả tình trạng" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả tình trạng</SelectItem>
            {(Object.keys(CONDITION_META) as ConditionGrade[]).map((grade) => (
              <SelectItem key={grade} value={grade}>
                {CONDITION_META[grade].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => resetFilter(defaultRange)}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset bộ lọc
        </Button>
      </div>

      {/* Chip bộ lọc đang áp (hiển thị cả cross-filter từ biểu đồ) */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Filter className="h-3 w-3" /> Đang lọc:
          </span>
          {activeChips.map((chip) => (
            <Badge
              key={chip.key}
              variant="secondary"
              className="gap-1 pr-1 text-xs font-normal"
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.onClear}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Bỏ lọc ${chip.label}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
