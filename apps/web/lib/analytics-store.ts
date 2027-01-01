'use client';

import { create } from 'zustand';

export interface DashboardFilter {
  from?: string;
  to?: string;
  categoryId?: number;
  utmSource?: string;
  province?: string;
  condition?: string;
}

export interface AnalyticsMeta {
  minDate: string | null;
  maxDate: string | null;
  categories: Array<{ id: number; name: string; parentId: number | null }>;
  utmSources: string[];
}

interface DashboardStoreState {
  filter: DashboardFilter;
  initialized: boolean;
  setFilter: (patch: Partial<DashboardFilter>) => void;
  replaceFilter: (next: DashboardFilter) => void;
  resetFilter: (defaultRange?: { from?: string; to?: string }) => void;
  markInitialized: () => void;
}

export const useDashboardStore = create<DashboardStoreState>((set) => ({
  filter: {},
  initialized: false,
  setFilter: (patch) =>
    set((state) => {
      const next: DashboardFilter = { ...state.filter, ...patch };
      (Object.keys(next) as Array<keyof DashboardFilter>).forEach((k) => {
        if (next[k] === undefined || next[k] === '' || Number.isNaN(next[k])) {
          delete next[k];
        }
      });
      return { filter: next };
    }),
  replaceFilter: (next) => set({ filter: next, initialized: true }),
  resetFilter: (defaultRange) =>
    set({
      filter: {
        ...(defaultRange?.from ? { from: defaultRange.from } : {}),
        ...(defaultRange?.to ? { to: defaultRange.to } : {}),
      },
    }),
  markInitialized: () => set({ initialized: true }),
}));

export function buildAnalyticsQuery(
  filter: DashboardFilter,
  extra?: Record<string, string | number | undefined | null>,
): string {
  const params = new URLSearchParams();
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.categoryId) params.set('categoryId', String(filter.categoryId));
  if (filter.utmSource) params.set('utmSource', filter.utmSource);
  if (filter.province) params.set('province', filter.province);
  if (filter.condition) params.set('condition', filter.condition);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && v !== null && v !== '') {
        params.set(k, String(v));
      }
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function parseFilterFromSearchParams(
  sp: URLSearchParams,
): DashboardFilter {
  const f: DashboardFilter = {};
  const from = sp.get('from');
  const to = sp.get('to');
  const cat = sp.get('categoryId');
  const utm = sp.get('utmSource');
  const prov = sp.get('province');
  const cond = sp.get('condition');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) f.from = from;
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) f.to = to;
  if (cat && !Number.isNaN(Number(cat)) && Number(cat) > 0) {
    f.categoryId = Number(cat);
  }
  if (utm) f.utmSource = utm;
  if (prov) f.province = prov;
  if (cond) f.condition = cond;
  return f;
}

export function shiftIsoDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatShortVnd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)} tỷ`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} tr`;
  if (abs >= 1_000) return `${Math.round(value / 1_000)}k`;
  return `${Math.round(value)}`;
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export const UTM_LABELS: Record<string, string> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  google: 'Google',
  direct: 'Trực tiếp (Direct)',
  email: 'Email',
  referral: 'Giới thiệu (Referral)',
};

export interface CsvColumn<T> {
  header: string;
  accessor: (row: T) => string | number | boolean | null | undefined;
}

export function exportToCsv<T>(
  filename: string,
  columns: CsvColumn<T>[],
  rows: T[],
): void {
  if (typeof window === 'undefined') return;
  const escapeCell = (val: unknown) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const headerLine = columns.map((c) => escapeCell(c.header)).join(',');
  const bodyLines = rows.map((row) =>
    columns.map((c) => escapeCell(c.accessor(row))).join(','),
  );
  const csv = '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
