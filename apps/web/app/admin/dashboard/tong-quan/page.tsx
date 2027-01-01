'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import useSWR from 'swr';
import type { EChartsOption } from 'echarts';
import {
  Banknote,
  ExternalLink,
  Leaf,
  Package,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  UTM_LABELS,
  buildAnalyticsQuery,
  exportToCsv,
  formatNumber,
  formatPct,
  formatShortVnd,
  useDashboardStore,
} from '@/lib/analytics-store';
import { CONDITION_META, ConditionGrade, formatVnd } from '@/lib/format';
import { ChartCard } from '@/components/charts/ChartCard';
import { EChartBox, useVietnamMapReady } from '@/components/charts/EChartBox';
import { KpiSparkCard } from '@/components/charts/KpiSparkCard';
import {
  OrderDrillDrawer,
  OrderDrillTarget,
} from '@/components/charts/OrderDrillDrawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface KpiMetric {
  value: number;
  prev: number;
  delta: number | null;
  spark: number[];
}

interface KpisResp {
  gmv: KpiMetric;
  revenue: KpiMetric;
  escrowHeld: KpiMetric;
  orders: KpiMetric;
  aov: KpiMetric;
  co2: KpiMetric;
}

interface RevenueRow {
  period: string;
  gmv: number;
  revenue: number;
  orders: number;
  aov: number;
  gmvDelta: number | null;
}

interface GeoRow {
  name: string;
  orders: number;
  gmv: number;
  revenue: number;
  aov: number;
  gmvDelta: number | null;
}

interface CategoryNode {
  id: number;
  name: string;
  value: number;
  orders: number;
  children?: CategoryNode[];
}

interface FunnelStep {
  name: string;
  label: string;
  sessions: number;
  rateFromStart: number;
  rateFromPrev: number;
}

interface UtmRow {
  source: string;
  sessions: number;
  orders: number;
  revenue: number;
  cr: number;
  aov: number;
}

interface CampaignRow {
  source: string;
  campaign: string;
  sessions: number;
  orders: number;
  revenue: number;
  cr: number;
}

interface DrillProductRow {
  listingId: number;
  slug: string;
  title: string;
  price: number;
  condition: ConditionGrade;
  category: string;
  orderCode: string;
  province: string;
  createdAt: string;
  seller: string;
}

const fetcher = <T,>(url: string) => api.get<T>(url);

export default function DashboardOverviewPage() {
  const { filter, setFilter } = useDashboardStore();
  const mapReady = useVietnamMapReady();

  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('week');
  const [catChartType, setCatChartType] = useState<'treemap' | 'sunburst'>('treemap');
  const [drillTarget, setDrillTarget] = useState<OrderDrillTarget | null>(null);

  const qs = buildAnalyticsQuery(filter);
  const revQs = buildAnalyticsQuery(filter, { granularity });

  const { data: kpis, isLoading: kpisLoading } = useSWR<KpisResp>(
    `/admin/analytics/kpis${qs}`,
    fetcher,
  );
  const { data: revData, isLoading: revLoading } = useSWR<{
    granularity: string;
    rows: RevenueRow[];
  }>(`/admin/analytics/revenue-series${revQs}`, fetcher);
  const { data: geoData, isLoading: geoLoading } = useSWR<{ rows: GeoRow[] }>(
    `/admin/analytics/geo${qs}`,
    fetcher,
  );
  const { data: catData, isLoading: catLoading } = useSWR<{
    tree: CategoryNode[];
    total: number;
  }>(`/admin/analytics/category-tree${qs}`, fetcher);
  const { data: funnelData, isLoading: funnelLoading } = useSWR<{
    steps: FunnelStep[];
  }>(`/admin/analytics/funnel${qs}`, fetcher);
  const { data: utmData, isLoading: utmLoading } = useSWR<{
    rows: UtmRow[];
    campaigns: CampaignRow[];
  }>(`/admin/analytics/utm${qs}`, fetcher);
  const { data: drillProducts } = useSWR<{ rows: DrillProductRow[] }>(
    filter.categoryId ? `/admin/analytics/drill/products${qs}` : null,
    fetcher,
  );

  // 1. Time-series Option (GMV + Doanh thu sàn + Số đơn + dataZoom)
  const revenueOption = useMemo<EChartsOption>(() => {
    const rows = revData?.rows ?? [];
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const idx = list[0]?.dataIndex ?? 0;
          const row = rows[idx];
          if (!row) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">Kỳ ${row.period}</div>`,
            `<div>GMV: <b>${formatVnd(row.gmv)}</b> <span style="color:${(row.gmvDelta ?? 0) >= 0 ? '#16a34a' : '#dc2626'}">(${formatPct(row.gmvDelta)} so kỳ trước)</span></div>`,
            `<div>Doanh thu sàn: <b>${formatVnd(row.revenue)}</b></div>`,
            `<div>Số đơn: <b>${formatNumber(row.orders)}</b> · AOV: <b>${formatVnd(row.aov)}</b></div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 12 } },
      grid: { left: 56, right: 48, top: 36, bottom: 60 },
      dataZoom: [
        { type: 'inside' },
        { type: 'slider', height: 18, bottom: 8 },
      ],
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.period),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'VND',
          axisLabel: { fontSize: 11, formatter: (v: number) => formatShortVnd(v) },
        },
        {
          type: 'value',
          name: 'Đơn',
          splitLine: { show: false },
          axisLabel: { fontSize: 11 },
        },
      ],
      series: [
        {
          name: 'GMV',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: '#22c55e', borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => Math.round(r.gmv)),
        },
        {
          name: 'Doanh thu sàn',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: '#0ea5e9', borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => Math.round(r.revenue)),
        },
        {
          name: 'Số đơn',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: '#f59e0b' },
          itemStyle: { color: '#f59e0b' },
          data: rows.map((r) => r.orders),
        },
      ],
    };
  }, [revData?.rows]);

  // 2. Choropleth bản đồ Việt Nam (cross-filter tỉnh)
  const geoOption = useMemo<EChartsOption>(() => {
    const rows = geoData?.rows ?? [];
    const maxGmv = Math.max(1, ...rows.map((r) => r.gmv));
    const mapByName = new Map(rows.map((r) => [r.name, r]));
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          const row = mapByName.get(params.name);
          if (!row) {
            return `<div style="font-weight:600">${params.name}</div><div>Chưa có đơn hàng trong kỳ</div>`;
          }
          return [
            `<div style="font-weight:600;margin-bottom:4px">${row.name}</div>`,
            `<div>GMV: <b>${formatVnd(row.gmv)}</b> (${formatPct(row.gmvDelta)} so kỳ trước)</div>`,
            `<div>Số đơn: <b>${formatNumber(row.orders)}</b> · AOV: <b>${formatVnd(row.aov)}</b></div>`,
            `<div style="font-size:11px;color:#64748b;margin-top:3px">Nhấn để lọc toàn trang theo tỉnh này</div>`,
          ].join('');
        },
      },
      visualMap: {
        min: 0,
        max: maxGmv,
        left: 'left',
        bottom: 10,
        text: ['Cao', 'Thấp'],
        calculable: true,
        inRange: {
          color: ['#ecfdf5', '#a7f3d0', '#34d399', '#059669', '#065f46'],
        },
        textStyle: { fontSize: 11 },
      },
      series: [
        {
          name: 'GMV theo tỉnh/TP',
          type: 'map',
          map: 'vietnam',
          roam: true,
          zoom: 1.15,
          emphasis: {
            label: { show: true, color: '#0f172a', fontWeight: 'bold' },
            itemStyle: { areaColor: '#facc15' },
          },
          select: {
            label: { show: true, color: '#0f172a' },
            itemStyle: { areaColor: '#f59e0b' },
          },
          selectedMode: 'single',
          data: rows.map((r) => ({
            name: r.name,
            value: Math.round(r.gmv),
            selected: filter.province === r.name,
          })),
        },
      ],
    };
  }, [geoData?.rows, filter.province]);

  // 3. Category Treemap / Sunburst (cross-filter + drill-down)
  const categoryOption = useMemo<EChartsOption>(() => {
    const tree = catData?.tree ?? [];
    const total = catData?.total || 1;
    const tooltipFmt = (info: any) => {
      const d = info.data || {};
      const val = Number(d.value || 0);
      const orders = Number(d.orders || 0);
      const share = ((val / total) * 100).toFixed(1);
      const aov = orders ? val / orders : 0;
      return [
        `<div style="font-weight:600;margin-bottom:4px">${d.name ?? info.name}</div>`,
        `<div>GMV: <b>${formatVnd(val)}</b> (${share}% tổng)</div>`,
        `<div>Số đơn: <b>${formatNumber(orders)}</b> · AOV: <b>${formatVnd(aov)}</b></div>`,
        `<div style="font-size:11px;color:#64748b;margin-top:3px">Nhấn để lọc & xem danh sách sản phẩm</div>`,
      ].join('');
    };

    if (catChartType === 'sunburst') {
      return {
        tooltip: { trigger: 'item', formatter: tooltipFmt },
        series: [
          {
            type: 'sunburst',
            radius: ['18%', '90%'],
            nodeClick: false,
            sort: undefined,
            label: { fontSize: 11, minAngle: 12 },
            data: tree.map((p) => ({
              id: p.id,
              name: p.name,
              value: Math.round(p.value),
              orders: p.orders,
              children: (p.children ?? []).map((c) => ({
                id: c.id,
                name: c.name,
                value: Math.round(c.value),
                orders: c.orders,
              })),
            })),
          },
        ],
      };
    }

    return {
      tooltip: { formatter: tooltipFmt },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          label: {
            show: true,
            formatter: (p: any) => `${p.name}\n${formatShortVnd(p.value)}`,
            fontSize: 11,
          },
          upperLabel: { show: true, height: 22, fontSize: 11, fontWeight: 600 },
          levels: [
            { itemStyle: { borderColor: '#fff', borderWidth: 3, gapWidth: 3 } },
            { itemStyle: { borderColor: '#f8fafc', borderWidth: 1.5, gapWidth: 2 } },
          ],
          data: tree.map((p) => ({
            id: p.id,
            name: p.name,
            value: Math.round(p.value),
            orders: p.orders,
            children: (p.children ?? []).map((c) => ({
              id: c.id,
              name: c.name,
              value: Math.round(c.value),
              orders: c.orders,
            })),
          })),
        },
      ],
    };
  }, [catData, catChartType]);

  // 4. Funnel chuyển đổi
  const funnelOption = useMemo<EChartsOption>(() => {
    const steps = funnelData?.steps ?? [];
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          const s: FunnelStep | undefined = steps[p.dataIndex];
          if (!s) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">${s.label}</div>`,
            `<div>Số phiên: <b>${formatNumber(s.sessions)}</b></div>`,
            `<div>Tỷ lệ so với đầu phễu: <b>${s.rateFromStart.toFixed(2)}%</b></div>`,
            `<div>Chuyển tiếp từ bước trước: <b>${s.rateFromPrev.toFixed(1)}%</b></div>`,
          ].join('');
        },
      },
      color: ['#15803d', '#16a34a', '#22c55e', '#4ade80', '#f59e0b'],
      series: [
        {
          type: 'funnel',
          left: '8%',
          right: '8%',
          top: 12,
          bottom: 12,
          minSize: '18%',
          sort: 'none',
          gap: 4,
          label: {
            show: true,
            position: 'inside',
            color: '#0f172a',
            fontSize: 11,
            formatter: (p: any) => {
              const s = steps[p.dataIndex];
              return s
                ? `${s.label}: ${formatNumber(s.sessions)} (${s.rateFromStart.toFixed(1)}%)`
                : p.name;
            },
          },
          data: steps.map((s) => ({ name: s.label, value: s.sessions })),
        },
      ],
    };
  }, [funnelData?.steps]);

  // 5. UTM Attribution (Bar + đường CR trục phụ, click cột để cross-filter utmSource)
  const utmOption = useMemo<EChartsOption>(() => {
    const rows = utmData?.rows ?? [];
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const r = rows[list[0]?.dataIndex ?? 0];
          if (!r) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">${UTM_LABELS[r.source] ?? r.source}</div>`,
            `<div>Phiên (Sessions): <b>${formatNumber(r.sessions)}</b></div>`,
            `<div>Đơn hàng: <b>${formatNumber(r.orders)}</b> · CR: <b>${r.cr.toFixed(2)}%</b></div>`,
            `<div>Doanh thu GMV: <b>${formatVnd(r.revenue)}</b> · AOV: <b>${formatVnd(r.aov)}</b></div>`,
            `<div style="font-size:11px;color:#64748b;margin-top:3px">Nhấn vào cột để lọc toàn trang theo kênh này</div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 50, top: 36, bottom: 32 },
      xAxis: {
        type: 'category',
        data: rows.map((r) => UTM_LABELS[r.source] ?? r.source),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'GMV (VND)',
          axisLabel: { fontSize: 11, formatter: (v: number) => formatShortVnd(v) },
        },
        {
          type: 'value',
          name: 'CR (%)',
          splitLine: { show: false },
          axisLabel: { fontSize: 11, formatter: (v: number) => `${v}%` },
        },
      ],
      series: [
        {
          name: 'Doanh thu GMV',
          type: 'bar',
          stack: 'utm',
          barMaxWidth: 36,
          data: rows.map((r) => ({
            value: Math.round(r.revenue),
            itemStyle: {
              color: filter.utmSource === r.source ? '#ea580c' : '#16a34a',
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
        {
          name: 'Tỷ lệ chuyển đổi (CR%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 8,
          lineStyle: { width: 2.5, color: '#2563eb' },
          itemStyle: { color: '#2563eb' },
          data: rows.map((r) => Number(r.cr.toFixed(2))),
        },
      ],
    };
  }, [utmData?.rows, filter.utmSource]);

  const topRevenueUtm = utmData?.rows?.[0];
  const topCrUtm = useMemo(() => {
    const rows = utmData?.rows ?? [];
    return [...rows].sort((a, b) => b.cr - a.cr)[0];
  }, [utmData?.rows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Dashboard Tổng quan & Tăng trưởng
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi GMV, doanh thu sàn, địa lý, danh mục, phễu chuyển đổi và hiệu quả kênh UTM. Nhấn vào tỉnh, danh mục hoặc kênh UTM để lọc chéo toàn trang.
          </p>
        </div>
        {topRevenueUtm && topCrUtm && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-200">
              GMV cao nhất: {UTM_LABELS[topRevenueUtm.source] ?? topRevenueUtm.source} ({formatShortVnd(topRevenueUtm.revenue)})
            </Badge>
            <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-200">
              CR cao nhất: {UTM_LABELS[topCrUtm.source] ?? topCrUtm.source} ({topCrUtm.cr.toFixed(2)}%)
            </Badge>
          </div>
        )}
      </div>

      {/* 6 KPI Card có Sparkline */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiSparkCard
          title="Tổng GMV"
          valueText={formatShortVnd(kpis?.gmv.value ?? 0)}
          subText={`Kỳ trước: ${formatShortVnd(kpis?.gmv.prev ?? 0)}`}
          delta={kpis?.gmv.delta}
          spark={kpis?.gmv.spark}
          color="#16a34a"
          icon={<TrendingUp className="h-4 w-4" />}
          loading={kpisLoading}
        />
        <KpiSparkCard
          title="Doanh thu sàn"
          valueText={formatShortVnd(kpis?.revenue.value ?? 0)}
          subText="Hoa hồng + Phí bảo vệ"
          delta={kpis?.revenue.delta}
          spark={kpis?.revenue.spark}
          color="#0ea5e9"
          icon={<Banknote className="h-4 w-4" />}
          loading={kpisLoading}
        />
        <KpiSparkCard
          title="Tiền giữ Escrow"
          valueText={formatShortVnd(kpis?.escrowHeld.value ?? 0)}
          subText="Đang bảo vệ trong kỳ"
          delta={kpis?.escrowHeld.delta}
          spark={kpis?.escrowHeld.spark}
          color="#6366f1"
          icon={<ShieldCheck className="h-4 w-4" />}
          loading={kpisLoading}
        />
        <KpiSparkCard
          title="Số đơn hàng"
          valueText={formatNumber(kpis?.orders.value ?? 0)}
          subText="Nhấn để xem danh sách đơn →"
          delta={kpis?.orders.delta}
          spark={kpis?.orders.spark}
          color="#f59e0b"
          icon={<Package className="h-4 w-4" />}
          loading={kpisLoading}
          onClick={() =>
            setDrillTarget({
              title: 'Danh sách đơn hàng theo bộ lọc',
              description: `Hiển thị đơn đã thanh toán khớp bộ lọc hiện tại.`,
            })
          }
          clickHint="Nhấn để mở danh sách đơn hàng chi tiết"
        />
        <KpiSparkCard
          title="AOV trung bình"
          valueText={formatVnd(Math.round(kpis?.aov.value ?? 0))}
          subText={`Kỳ trước: ${formatVnd(Math.round(kpis?.aov.prev ?? 0))}`}
          delta={kpis?.aov.delta}
          spark={kpis?.aov.spark}
          color="#8b5cf6"
          icon={<ShoppingBag className="h-4 w-4" />}
          loading={kpisLoading}
        />
        <KpiSparkCard
          title="CO₂ tiết kiệm"
          valueText={`${formatNumber(kpis?.co2.value ?? 0, 1)} kg`}
          subText="Từ đồ tái sử dụng"
          delta={kpis?.co2.delta}
          spark={kpis?.co2.spark}
          color="#10b981"
          icon={<Leaf className="h-4 w-4" />}
          loading={kpisLoading}
        />
      </div>

      {/* Time-series GMV, Doanh thu sàn, Số đơn */}
      <ChartCard
        title="Diễn biến GMV, Doanh thu sàn & Số đơn theo thời gian"
        description="Kéo thanh trượt phía dưới để thu phóng (dataZoom) các ngày cao điểm sale."
        loading={revLoading}
        isEmpty={!revData?.rows?.length}
        actions={
          <div className="flex rounded-md border p-0.5">
            {(
              [
                ['day', 'Ngày'],
                ['week', 'Tuần'],
                ['month', 'Tháng'],
              ] as const
            ).map(([g, label]) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`rounded px-2 py-0.5 text-xs font-medium transition ${
                  granularity === g
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
        onExportCsv={() =>
          exportToCsv(
            `doanh-thu-${granularity}.csv`,
            [
              { header: 'Kỳ', accessor: (r) => r.period },
              { header: 'GMV (VND)', accessor: (r) => Math.round(r.gmv) },
              { header: 'Doanh thu sàn (VND)', accessor: (r) => Math.round(r.revenue) },
              { header: 'Số đơn', accessor: (r) => r.orders },
              { header: 'AOV (VND)', accessor: (r) => Math.round(r.aov) },
              { header: 'Tăng trưởng GMV (%)', accessor: (r) => r.gmvDelta?.toFixed(2) ?? '' },
            ],
            revData?.rows ?? [],
          )
        }
      >
        <EChartBox option={revenueOption} height={350} />
      </ChartCard>

      {/* Geo-map + Category Treemap/Sunburst */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Phân bố GMV theo tỉnh/thành Việt Nam"
          description="Nhấn vào 1 tỉnh trên bản đồ (hoặc danh sách) để cross-filter toàn trang."
          loading={geoLoading || !mapReady}
          isEmpty={!geoData?.rows?.length}
          onExportCsv={() =>
            exportToCsv(
              'gmv-theo-tinh.csv',
              [
                { header: 'Tỉnh/TP', accessor: (r) => r.name },
                { header: 'Số đơn', accessor: (r) => r.orders },
                { header: 'GMV (VND)', accessor: (r) => Math.round(r.gmv) },
                { header: 'AOV (VND)', accessor: (r) => Math.round(r.aov) },
                { header: 'So kỳ trước (%)', accessor: (r) => r.gmvDelta?.toFixed(2) ?? '' },
              ],
              geoData?.rows ?? [],
            )
          }
        >
          <EChartBox
            option={geoOption}
            height={420}
            onEvents={{
              click: (p: any) => {
                if (!p?.name) return;
                setFilter({
                  province: p.name === filter.province ? undefined : p.name,
                });
              },
            }}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(geoData?.rows ?? []).slice(0, 6).map((r) => {
              const selected = filter.province === r.name;
              return (
                <Button
                  key={r.name}
                  type="button"
                  size="sm"
                  variant={selected ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() =>
                    setFilter({ province: selected ? undefined : r.name })
                  }
                >
                  {r.name}: {formatShortVnd(r.gmv)} ({r.orders})
                </Button>
              );
            })}
          </div>
        </ChartCard>

        <ChartCard
          title="Cơ cấu GMV theo danh mục (Cha → Con)"
          description="Nhấn vào ô danh mục để lọc toàn trang & mở bảng sản phẩm drill-down bên dưới."
          loading={catLoading}
          isEmpty={!catData?.tree?.length}
          actions={
            <div className="flex rounded-md border p-0.5">
              <button
                type="button"
                onClick={() => setCatChartType('treemap')}
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  catChartType === 'treemap'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Treemap
              </button>
              <button
                type="button"
                onClick={() => setCatChartType('sunburst')}
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  catChartType === 'sunburst'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Sunburst
              </button>
            </div>
          }
          onExportCsv={() => {
            const flat = (catData?.tree ?? []).flatMap((p) =>
              (p.children ?? []).map((c) => ({
                parent: p.name,
                category: c.name,
                orders: c.orders,
                gmv: Math.round(c.value),
              })),
            );
            exportToCsv(
              'gmv-danh-muc.csv',
              [
                { header: 'Danh mục cha', accessor: (r) => r.parent },
                { header: 'Danh mục con', accessor: (r) => r.category },
                { header: 'Số đơn', accessor: (r) => r.orders },
                { header: 'GMV (VND)', accessor: (r) => r.gmv },
              ],
              flat,
            );
          }}
        >
          <EChartBox
            option={categoryOption}
            height={420}
            onEvents={{
              click: (p: any) => {
                const catId = p?.data?.id;
                if (!catId) return;
                setFilter({
                  categoryId: catId === filter.categoryId ? undefined : Number(catId),
                });
              },
            }}
          />
        </ChartCard>
      </div>

      {/* Drill-down cấp 3: sản phẩm trong danh mục đang chọn */}
      {filter.categoryId && (
        <ChartCard
          title="Drill-down: Sản phẩm bán ra trong danh mục đã chọn"
          description="Top 20 sản phẩm giá trị cao nhất theo bộ lọc hiện tại. Nhấn mã đơn hoặc sản phẩm để xem chi tiết."
          isEmpty={!drillProducts?.rows?.length}
          actions={
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setFilter({ categoryId: undefined })}
            >
              Đóng drill-down
            </Button>
          }
          onExportCsv={() =>
            exportToCsv(
              `san-pham-danh-muc-${filter.categoryId}.csv`,
              [
                { header: 'Sản phẩm', accessor: (r) => r.title },
                { header: 'Danh mục', accessor: (r) => r.category },
                { header: 'Tình trạng', accessor: (r) => r.condition },
                { header: 'Giá bán (VND)', accessor: (r) => r.price },
                { header: 'Mã đơn', accessor: (r) => r.orderCode },
                { header: 'Tỉnh', accessor: (r) => r.province },
                { header: 'Người bán', accessor: (r) => r.seller },
              ],
              drillProducts?.rows ?? [],
            )
          }
        >
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead>Danh mục</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead className="text-right">Giá bán</TableHead>
                  <TableHead>Mã đơn</TableHead>
                  <TableHead>Tỉnh · Seller</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(drillProducts?.rows ?? []).map((p) => {
                  const cm = CONDITION_META[p.condition];
                  return (
                    <TableRow key={`${p.orderCode}-${p.listingId}`}>
                      <TableCell className="max-w-[260px] truncate text-xs font-medium">
                        <Link
                          href={`/san-pham/${p.slug}`}
                          className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                        >
                          {p.title}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">{p.category}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[11px] ${cm?.className ?? ''}`}>
                          {cm?.label ?? p.condition}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold">
                        {formatVnd(p.price)}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <Link
                          href={`/tai-khoan/don-mua/${p.orderCode}`}
                          className="text-primary hover:underline"
                        >
                          {p.orderCode}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {p.province} · @{p.seller}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </ChartCard>
      )}

      {/* Funnel + UTM Attribution */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Phễu chuyển đổi hành vi (Funnel)"
          description="Đếm phiên (session distinct) đi qua 5 bước từ bảng Event."
          loading={funnelLoading}
          isEmpty={!funnelData?.steps?.some((s) => s.sessions > 0)}
          onExportCsv={() =>
            exportToCsv(
              'funnel-chuyen-doi.csv',
              [
                { header: 'Bước', accessor: (r) => r.label },
                { header: 'Event', accessor: (r) => r.name },
                { header: 'Số phiên', accessor: (r) => r.sessions },
                { header: '% từ đầu phễu', accessor: (r) => r.rateFromStart.toFixed(2) },
                { header: '% từ bước trước', accessor: (r) => r.rateFromPrev.toFixed(2) },
              ],
              funnelData?.steps ?? [],
            )
          }
        >
          <EChartBox option={funnelOption} height={340} />
        </ChartCard>

        <ChartCard
          title="Hiệu quả kênh UTM (GMV & Tỷ lệ chuyển đổi CR)"
          description="Nhấn vào cột kênh để lọc toàn trang theo nguồn traffic."
          loading={utmLoading}
          isEmpty={!utmData?.rows?.length}
          onExportCsv={() =>
            exportToCsv(
              'utm-attribution.csv',
              [
                { header: 'Kênh UTM', accessor: (r) => r.source },
                { header: 'Phiên', accessor: (r) => r.sessions },
                { header: 'Đơn hàng', accessor: (r) => r.orders },
                { header: 'Doanh thu GMV (VND)', accessor: (r) => Math.round(r.revenue) },
                { header: 'CR (%)', accessor: (r) => r.cr.toFixed(2) },
                { header: 'AOV (VND)', accessor: (r) => Math.round(r.aov) },
              ],
              utmData?.rows ?? [],
            )
          }
        >
          <EChartBox
            option={utmOption}
            height={340}
            onEvents={{
              click: (p: any) => {
                const row = utmData?.rows?.[p?.dataIndex];
                if (!row) return;
                setFilter({
                  utmSource: row.source === filter.utmSource ? undefined : row.source,
                });
              },
            }}
          />
        </ChartCard>
      </div>

      {/* Bảng chi tiết theo nguồn & chiến dịch UTM */}
      <ChartCard
        title="Chi tiết đóng góp theo nguồn & chiến dịch UTM"
        description="Trả lời trực tiếp: nguồn traffic và chiến dịch nào mang lại nhiều đơn & doanh thu nhất."
        loading={utmLoading}
        isEmpty={!utmData?.campaigns?.length}
        onExportCsv={() =>
          exportToCsv(
            'utm-campaigns.csv',
            [
              { header: 'Nguồn', accessor: (r) => r.source },
              { header: 'Chiến dịch', accessor: (r) => r.campaign },
              { header: 'Phiên', accessor: (r) => r.sessions },
              { header: 'Đơn', accessor: (r) => r.orders },
              { header: 'GMV (VND)', accessor: (r) => Math.round(r.revenue) },
              { header: 'CR (%)', accessor: (r) => r.cr.toFixed(2) },
            ],
            utmData?.campaigns ?? [],
          )
        }
      >
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kênh (utm_source)</TableHead>
                <TableHead>Chiến dịch (utm_campaign)</TableHead>
                <TableHead className="text-right">Phiên</TableHead>
                <TableHead className="text-right">Đơn hàng</TableHead>
                <TableHead className="text-right">CR</TableHead>
                <TableHead className="text-right">Doanh thu GMV</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(utmData?.campaigns ?? []).map((c) => (
                <TableRow
                  key={`${c.source}-${c.campaign}`}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() =>
                    setFilter({
                      utmSource: c.source === filter.utmSource ? undefined : c.source,
                    })
                  }
                >
                  <TableCell className="text-xs font-medium">
                    {UTM_LABELS[c.source] ?? c.source}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {c.campaign}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatNumber(c.sessions)}
                  </TableCell>
                  <TableCell className="text-right text-xs font-medium">
                    {formatNumber(c.orders)}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    <Badge
                      variant="outline"
                      className={
                        c.cr >= 4
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-50 text-slate-700'
                      }
                    >
                      {c.cr.toFixed(2)}%
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold">
                    {formatVnd(Math.round(c.revenue))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </ChartCard>

      <OrderDrillDrawer
        target={drillTarget}
        onClose={() => setDrillTarget(null)}
      />
    </div>
  );
}
