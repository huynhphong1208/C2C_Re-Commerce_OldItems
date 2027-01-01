'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import type { EChartsOption } from 'echarts';
import { AlertTriangle, Clock, ShieldCheck, Users } from 'lucide-react';
import { ORDER_STATUS_LABELS, OrderStatus } from '@reloop/shared';
import { api } from '@/lib/api';
import {
  buildAnalyticsQuery,
  exportToCsv,
  formatNumber,
  formatShortVnd,
  useDashboardStore,
} from '@/lib/analytics-store';
import { formatVnd } from '@/lib/format';
import { ChartCard } from '@/components/charts/ChartCard';
import { EChartBox } from '@/components/charts/EChartBox';
import {
  OrderDrillDrawer,
  OrderDrillTarget,
} from '@/components/charts/OrderDrillDrawer';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface EscrowFlowResp {
  nodes: string[];
  links: Array<{ source: string; target: string; value: number }>;
}

interface EscrowBalanceRow {
  day: string;
  heldIn: number;
  released: number;
  refunded: number;
  balance: number;
  cumReleased: number;
  cumRefunded: number;
}

interface SlaMetric {
  key: string;
  label: string;
  slaHours: number | null;
  n: number;
  low: number;
  q1: number;
  median: number;
  q3: number;
  high: number;
  outliers: number[];
}

interface SellerRiskRow {
  sellerId: number;
  username: string;
  fullName: string;
  orders: number;
  gmv: number;
  disputes: number;
  reputation: number;
  disputeRate: number;
  risk: 'HIGH' | 'MEDIUM' | 'LOW';
}

const STATUS_COLORS: Record<string, string> = {
  PENDING_PAYMENT: '#94a3b8',
  PAID_HELD: '#3b82f6',
  SHIPPED: '#0ea5e9',
  DELIVERED: '#6366f1',
  DISPUTED: '#ef4444',
  COMPLETED: '#10b981',
  RELEASED: '#16a34a',
  CANCELLED: '#64748b',
  CANCELLED_REFUNDED: '#f97316',
  REFUNDED: '#e11d48',
  PARTIAL_REFUND: '#a855f7',
};

const fetcher = <T,>(url: string) => api.get<T>(url);

export default function DashboardEscrowPage() {
  const filter = useDashboardStore((s) => s.filter);
  const [balanceMode, setBalanceMode] = useState<'cumulative' | 'daily'>('cumulative');
  const [drillTarget, setDrillTarget] = useState<OrderDrillTarget | null>(null);

  const qs = buildAnalyticsQuery(filter);

  const { data: flowData, isLoading: flowLoading } = useSWR<EscrowFlowResp>(
    `/admin/analytics/escrow-flow${qs}`,
    fetcher,
  );
  const { data: balData, isLoading: balLoading } = useSWR<{
    rows: EscrowBalanceRow[];
  }>(`/admin/analytics/escrow-balance${qs}`, fetcher);
  const { data: slaData, isLoading: slaLoading } = useSWR<{
    metrics: SlaMetric[];
  }>(`/admin/analytics/sla${qs}`, fetcher);
  const { data: riskData, isLoading: riskLoading } = useSWR<{
    threshold: { high: number; medium: number };
    sellers: SellerRiskRow[];
  }>(`/admin/analytics/seller-risk${qs}`, fetcher);

  const statusLabel = (code: string) =>
    ORDER_STATUS_LABELS[code as OrderStatus]?.label ?? code;

  // 1. Sankey luồng chuyển trạng thái
  const sankeyOption = useMemo<EChartsOption>(() => {
    const nodes = (flowData?.nodes ?? []).map((code) => ({
      name: code,
      itemStyle: { color: STATUS_COLORS[code] ?? '#64748b' },
      label: { formatter: () => statusLabel(code), fontSize: 11 },
    }));
    const links = flowData?.links ?? [];
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          if (p.dataType === 'edge') {
            return [
              `<div style="font-weight:600">${statusLabel(p.data.source)} → ${statusLabel(p.data.target)}</div>`,
              `<div>Số lượt chuyển: <b>${formatNumber(p.data.value)}</b></div>`,
            ].join('');
          }
          return [
            `<div style="font-weight:600">${statusLabel(p.name)}</div>`,
            `<div>Tổng lưu lượng: <b>${formatNumber(p.value)}</b></div>`,
            `<div style="font-size:11px;color:#64748b;margin-top:2px">Nhấn để xem danh sách đơn ở trạng thái này</div>`,
          ].join('');
        },
      },
      series: [
        {
          type: 'sankey',
          left: 16,
          right: 130,
          top: 12,
          bottom: 12,
          nodeWidth: 16,
          nodeGap: 14,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient', curveness: 0.45, opacity: 0.45 },
          data: nodes,
          links,
        },
      ],
    };
  }, [flowData]);

  // 2. Stacked area số dư Escrow (HELD / RELEASED / REFUNDED theo ngày từ Ledger)
  const balanceOption = useMemo<EChartsOption>(() => {
    const rows = balData?.rows ?? [];
    const isCum = balanceMode === 'cumulative';
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const r = rows[list[0]?.dataIndex ?? 0];
          if (!r) return '';
          if (isCum) {
            return [
              `<div style="font-weight:600;margin-bottom:4px">Ngày ${r.day}</div>`,
              `<div>Đang giữ (HELD): <b>${formatVnd(Math.round(r.balance))}</b></div>`,
              `<div>Đã giải ngân lũy kế: <b>${formatVnd(Math.round(r.cumReleased))}</b></div>`,
              `<div>Đã hoàn tiền lũy kế: <b>${formatVnd(Math.round(r.cumRefunded))}</b></div>`,
            ].join('');
          }
          return [
            `<div style="font-weight:600;margin-bottom:4px">Ngày ${r.day}</div>`,
            `<div>Nạp vào ký quỹ: <b>${formatVnd(Math.round(r.heldIn))}</b></div>`,
            `<div>Giải ngân trong ngày: <b>${formatVnd(Math.round(r.released))}</b></div>`,
            `<div>Hoàn tiền trong ngày: <b>${formatVnd(Math.round(r.refunded))}</b></div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 20, top: 36, bottom: 52 },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 8 }],
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: rows.map((r) => r.day),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 11, formatter: (v: number) => formatShortVnd(v) },
      },
      series: isCum
        ? [
            {
              name: 'Đang giữ (HELD)',
              type: 'line',
              stack: 'escrow',
              areaStyle: { opacity: 0.45 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#3b82f6' },
              data: rows.map((r) => Math.max(0, Math.round(r.balance))),
            },
            {
              name: 'Đã giải ngân (RELEASED)',
              type: 'line',
              stack: 'escrow',
              areaStyle: { opacity: 0.4 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#16a34a' },
              data: rows.map((r) => Math.round(r.cumReleased)),
            },
            {
              name: 'Đã hoàn tiền (REFUNDED)',
              type: 'line',
              stack: 'escrow',
              areaStyle: { opacity: 0.45 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#ef4444' },
              data: rows.map((r) => Math.round(r.cumRefunded)),
            },
          ]
        : [
            {
              name: 'Vào ký quỹ',
              type: 'line',
              stack: 'flow',
              areaStyle: { opacity: 0.35 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#3b82f6' },
              data: rows.map((r) => Math.round(r.heldIn)),
            },
            {
              name: 'Giải ngân',
              type: 'line',
              stack: 'flow',
              areaStyle: { opacity: 0.35 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#16a34a' },
              data: rows.map((r) => Math.round(r.released)),
            },
            {
              name: 'Hoàn tiền',
              type: 'line',
              stack: 'flow',
              areaStyle: { opacity: 0.4 },
              smooth: true,
              showSymbol: false,
              itemStyle: { color: '#ef4444' },
              data: rows.map((r) => Math.round(r.refunded)),
            },
          ],
    };
  }, [balData?.rows, balanceMode]);

  // 3. Boxplot SLA (giờ PAID->SHIPPED, SHIPPED->DELIVERED, PAID->RELEASED)
  const slaOption = useMemo<EChartsOption>(() => {
    const metrics = slaData?.metrics ?? [];
    const boxValues = metrics.map((m) => [
      Number(m.low.toFixed(1)),
      Number(m.q1.toFixed(1)),
      Number(m.median.toFixed(1)),
      Number(m.q3.toFixed(1)),
      Number(m.high.toFixed(1)),
    ]);
    const outlierPoints: Array<[number, number]> = [];
    metrics.forEach((m, idx) => {
      m.outliers.forEach((val) => {
        outlierPoints.push([idx, Number(val.toFixed(1))]);
      });
    });

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          if (p.seriesType === 'scatter') {
            const m = metrics[p.data[0]];
            return `<div style="font-weight:600">${m?.label ?? ''} (Ngoại lệ)</div><div>Thời gian: <b>${p.data[1]} giờ</b></div>`;
          }
          const m = metrics[p.dataIndex];
          if (!m) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">${m.label}</div>`,
            `<div>Số đơn đo: <b>${formatNumber(m.n)}</b></div>`,
            `<div>Min / Q1: <b>${m.low.toFixed(1)}h</b> / <b>${m.q1.toFixed(1)}h</b></div>`,
            `<div>Trung vị (Median): <b>${m.median.toFixed(1)}h</b></div>`,
            `<div>Q3 / Max: <b>${m.q3.toFixed(1)}h</b> / <b>${m.high.toFixed(1)}h</b></div>`,
            m.slaHours ? `<div style="color:#dc2626">Ngưỡng SLA: ${m.slaHours} giờ</div>` : '',
          ].join('');
        },
      },
      grid: { left: 52, right: 24, top: 28, bottom: 42 },
      xAxis: {
        type: 'category',
        data: metrics.map((m) => m.label),
        axisLabel: { fontSize: 11, interval: 0 },
      },
      yAxis: {
        type: 'value',
        name: 'Giờ',
        axisLabel: { fontSize: 11, formatter: (v: number) => `${v}h` },
      },
      series: [
        {
          name: 'Phân bố SLA',
          type: 'boxplot',
          data: boxValues,
          itemStyle: {
            color: '#dcfce7',
            borderColor: '#15803d',
            borderWidth: 2,
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#ef4444', type: 'dashed', width: 1.5 },
            label: { formatter: 'SLA gửi hàng 48h', position: 'insideEndTop', fontSize: 11 },
            data: [{ yAxis: 48 }],
          },
        },
        {
          name: 'Ngoại lệ (Outlier)',
          type: 'scatter',
          data: outlierPoints,
          symbolSize: 6,
          itemStyle: { color: '#f97316', opacity: 0.75 },
        },
      ],
    };
  }, [slaData?.metrics]);

  // 4. Scatter Bubble Seller rủi ro (click -> drawer đơn của seller)
  const riskOption = useMemo<EChartsOption>(() => {
    const sellers = riskData?.sellers ?? [];
    const maxGmv = Math.max(1, ...sellers.map((s) => s.gmv));
    const thresholdHigh = riskData?.threshold?.high ?? 8;

    const toPoint = (s: SellerRiskRow) => ({
      value: [s.orders, Number(s.disputeRate.toFixed(2)), Math.round(s.gmv)],
      seller: s,
    });

    const high = sellers.filter((s) => s.risk === 'HIGH').map(toPoint);
    const med = sellers.filter((s) => s.risk === 'MEDIUM').map(toPoint);
    const low = sellers.filter((s) => s.risk === 'LOW').map(toPoint);

    const symSize = (val: number[]) =>
      Math.max(10, Math.min(40, 10 + Math.sqrt((val[2] || 0) / maxGmv) * 30));

    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          const s: SellerRiskRow | undefined = p?.data?.seller;
          if (!s) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">@${s.username} (${s.fullName})</div>`,
            `<div>Số đơn: <b>${formatNumber(s.orders)}</b> · Khiếu nại: <b>${s.disputes}</b> (${s.disputeRate.toFixed(1)}%)</div>`,
            `<div>GMV: <b>${formatVnd(Math.round(s.gmv))}</b> · Uy tín: <b>${s.reputation.toFixed(1)}★</b></div>`,
            `<div style="font-size:11px;color:#64748b;margin-top:3px">Nhấn để mở danh sách đơn của người bán này</div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 24, top: 36, bottom: 42 },
      xAxis: {
        type: 'value',
        name: 'Số đơn',
        nameLocation: 'middle',
        nameGap: 24,
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: 'Tỷ lệ khiếu nại (%)',
        axisLabel: { fontSize: 11, formatter: (v: number) => `${v}%` },
      },
      series: [
        {
          name: `Rủi ro cao (≥${thresholdHigh}%)`,
          type: 'scatter',
          data: high,
          symbolSize: symSize,
          itemStyle: { color: '#dc2626', opacity: 0.85 },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#dc2626', type: 'dashed', width: 1.5 },
            label: { formatter: `Ngưỡng cảnh báo ${thresholdHigh}%`, position: 'insideEndTop', fontSize: 11 },
            data: [{ yAxis: thresholdHigh }],
          },
        },
        {
          name: 'Cần theo dõi (4–8%)',
          type: 'scatter',
          data: med,
          symbolSize: symSize,
          itemStyle: { color: '#f59e0b', opacity: 0.8 },
        },
        {
          name: 'An toàn (<4%)',
          type: 'scatter',
          data: low,
          symbolSize: symSize,
          itemStyle: { color: '#16a34a', opacity: 0.65 },
        },
      ],
    };
  }, [riskData]);

  const highRiskSellers = useMemo(
    () =>
      (riskData?.sellers ?? [])
        .filter((s) => s.risk !== 'LOW')
        .sort((a, b) => b.disputeRate - a.disputeRate),
    [riskData?.sellers],
  );

  const latestBal = balData?.rows?.[balData.rows.length - 1];
  const shipSla = slaData?.metrics?.find((m) => m.key === 'paid_shipped');
  const relSla = slaData?.metrics?.find((m) => m.key === 'paid_released');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Giám sát Escrow, SLA & Rủi ro Người bán
        </h1>
        <p className="text-sm text-muted-foreground">
          Theo dõi luồng chuyển trạng thái ký quỹ, số dư sổ cái kép, phân bố thời gian xử lý (SLA) và phát hiện người bán có tỷ lệ khiếu nại cao.
        </p>
      </div>

      {/* 4 tóm tắt nhanh Escrow */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Số dư đang giữ Escrow</span>
              <ShieldCheck className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-1 text-xl font-bold">
              {formatShortVnd(latestBal?.balance ?? 0)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Tại ngày {latestBal?.day ?? '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Trung vị gửi hàng (PAID→SHIP)</span>
              <Clock className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-1 text-xl font-bold">
              {shipSla ? `${shipSla.median.toFixed(1)} giờ` : '—'}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Cam kết SLA: ≤ 48 giờ (Q3: {shipSla ? `${shipSla.q3.toFixed(1)}h` : '—'})
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Trung vị giải ngân (PAID→REL)</span>
              <Clock className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-1 text-xl font-bold">
              {relSla ? `${(relSla.median / 24).toFixed(1)} ngày` : '—'}
            </div>
            <p className="text-[11px] text-muted-foreground">
              ({relSla ? `${relSla.median.toFixed(0)} giờ` : '—'}, n={relSla?.n ?? 0})
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Người bán rủi ro cao (≥8%)</span>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-rose-600">
              {highRiskSellers.filter((s) => s.risk === 'HIGH').length}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Trong {riskData?.sellers?.length ?? 0} seller có ≥ 3 đơn
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Sankey + Stacked Area Escrow Balance */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Sankey luồng trạng thái đơn & Escrow"
          description="Đếm số lượt chuyển trạng thái từ OrderStatusHistory. Nhấn vào 1 nút trạng thái để xem danh sách đơn."
          loading={flowLoading}
          isEmpty={!flowData?.links?.length}
          onExportCsv={() =>
            exportToCsv(
              'escrow-sankey.csv',
              [
                { header: 'Từ trạng thái', accessor: (r) => statusLabel(r.source) },
                { header: 'Đến trạng thái', accessor: (r) => statusLabel(r.target) },
                { header: 'Số lượt', accessor: (r) => r.value },
              ],
              flowData?.links ?? [],
            )
          }
        >
          <EChartBox
            option={sankeyOption}
            height={380}
            onEvents={{
              click: (p: any) => {
                if (p?.dataType === 'node' && p?.name) {
                  setDrillTarget({
                    title: `Đơn hàng ở trạng thái: ${statusLabel(p.name)}`,
                    status: p.name,
                  });
                }
              },
            }}
          />
        </ChartCard>

        <ChartCard
          title="Biến động số dư Escrow theo ngày (Ledger)"
          description="Theo dõi dòng tiền HELD, RELEASED và REFUNDED từ bảng bút toán sổ cái kép."
          loading={balLoading}
          isEmpty={!balData?.rows?.length}
          actions={
            <div className="flex rounded-md border p-0.5">
              <button
                type="button"
                onClick={() => setBalanceMode('cumulative')}
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  balanceMode === 'cumulative'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Lũy kế & Số dư
              </button>
              <button
                type="button"
                onClick={() => setBalanceMode('daily')}
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  balanceMode === 'daily'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                Theo ngày
              </button>
            </div>
          }
          onExportCsv={() =>
            exportToCsv(
              'escrow-balance.csv',
              [
                { header: 'Ngày', accessor: (r) => r.day },
                { header: 'Vào ký quỹ (VND)', accessor: (r) => Math.round(r.heldIn) },
                { header: 'Giải ngân ngày (VND)', accessor: (r) => Math.round(r.released) },
                { header: 'Hoàn tiền ngày (VND)', accessor: (r) => Math.round(r.refunded) },
                { header: 'Số dư HELD cuối ngày (VND)', accessor: (r) => Math.round(r.balance) },
                { header: 'Giải ngân lũy kế (VND)', accessor: (r) => Math.round(r.cumReleased) },
                { header: 'Hoàn tiền lũy kế (VND)', accessor: (r) => Math.round(r.cumRefunded) },
              ],
              balData?.rows ?? [],
            )
          }
        >
          <EChartBox option={balanceOption} height={380} />
        </ChartCard>
      </div>

      {/* Boxplot SLA + Scatter Seller rủi ro */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Boxplot phân bố thời gian SLA (Giờ)"
          description="Kiểm soát thời gian gửi hàng (ngưỡng SLA 48h), vận chuyển và giải ngân Escrow."
          loading={slaLoading}
          isEmpty={!slaData?.metrics?.some((m) => m.n > 0)}
          onExportCsv={() =>
            exportToCsv(
              'escrow-sla.csv',
              [
                { header: 'Chặng SLA', accessor: (r) => r.label },
                { header: 'Số đơn', accessor: (r) => r.n },
                { header: 'Min (h)', accessor: (r) => r.low.toFixed(2) },
                { header: 'Q1 (h)', accessor: (r) => r.q1.toFixed(2) },
                { header: 'Median (h)', accessor: (r) => r.median.toFixed(2) },
                { header: 'Q3 (h)', accessor: (r) => r.q3.toFixed(2) },
                { header: 'Max (h)', accessor: (r) => r.high.toFixed(2) },
              ],
              slaData?.metrics ?? [],
            )
          }
        >
          <EChartBox option={slaOption} height={370} />
        </ChartCard>

        <ChartCard
          title="Phát hiện Người bán rủi ro (Scatter Bubble)"
          description="Kích thước bong bóng = GMV. Nhấn vào 1 người bán để mở drawer danh sách đơn hàng của họ."
          loading={riskLoading}
          isEmpty={!riskData?.sellers?.length}
          onExportCsv={() =>
            exportToCsv(
              'seller-risk.csv',
              [
                { header: 'Username', accessor: (r) => r.username },
                { header: 'Họ tên', accessor: (r) => r.fullName },
                { header: 'Số đơn', accessor: (r) => r.orders },
                { header: 'Số khiếu nại', accessor: (r) => r.disputes },
                { header: 'Tỷ lệ khiếu nại (%)', accessor: (r) => r.disputeRate.toFixed(2) },
                { header: 'GMV (VND)', accessor: (r) => Math.round(r.gmv) },
                { header: 'Điểm uy tín', accessor: (r) => r.reputation.toFixed(2) },
                { header: 'Mức rủi ro', accessor: (r) => r.risk },
              ],
              riskData?.sellers ?? [],
            )
          }
        >
          <EChartBox
            option={riskOption}
            height={370}
            onEvents={{
              click: (p: any) => {
                const s: SellerRiskRow | undefined = p?.data?.seller;
                if (!s) return;
                setDrillTarget({
                  title: `Đơn hàng của @${s.username} (${s.fullName})`,
                  description: `${s.orders} đơn · ${s.disputes} khiếu nại (${s.disputeRate.toFixed(1)}%) · GMV ${formatVnd(Math.round(s.gmv))}`,
                  sellerId: s.sellerId,
                });
              },
            }}
          />
        </ChartCard>
      </div>

      {/* Bảng Seller cần lưu ý (click hàng cũng mở Drawer) */}
      <ChartCard
        title="Danh sách Người bán cần giám sát (Tỷ lệ khiếu nại ≥ 4%)"
        description="Nhấn vào bất kỳ dòng nào để kiểm tra toàn bộ đơn hàng liên quan."
        loading={riskLoading}
        isEmpty={highRiskSellers.length === 0}
        emptyText="Không có người bán nào vượt ngưỡng 4% khiếu nại trong kỳ."
      >
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Người bán</TableHead>
                <TableHead className="text-right">Số đơn</TableHead>
                <TableHead className="text-right">Khiếu nại</TableHead>
                <TableHead className="text-right">Tỷ lệ KN</TableHead>
                <TableHead className="text-right">GMV</TableHead>
                <TableHead className="text-right">Uy tín</TableHead>
                <TableHead>Mức cảnh báo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {highRiskSellers.map((s) => (
                <TableRow
                  key={s.sellerId}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() =>
                    setDrillTarget({
                      title: `Đơn hàng của @${s.username} (${s.fullName})`,
                      description: `${s.orders} đơn · ${s.disputes} khiếu nại (${s.disputeRate.toFixed(1)}%)`,
                      sellerId: s.sellerId,
                    })
                  }
                >
                  <TableCell className="text-xs font-medium">
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>@{s.username}</span>
                      <span className="text-muted-foreground">({s.fullName})</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-xs">{s.orders}</TableCell>
                  <TableCell className="text-right text-xs font-semibold text-rose-600">
                    {s.disputes}
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold">
                    {s.disputeRate.toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatVnd(Math.round(s.gmv))}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {s.reputation.toFixed(1)} ★
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        s.risk === 'HIGH'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }
                    >
                      {s.risk === 'HIGH' ? 'Rủi ro cao' : 'Cần theo dõi'}
                    </Badge>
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
