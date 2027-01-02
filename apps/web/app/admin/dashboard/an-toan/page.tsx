'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import type { EChartsOption } from 'echarts';
import {
  AlertOctagon,
  CreditCard,
  Link2,
  Moon,
  ShieldAlert,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  buildAnalyticsQuery,
  exportToCsv,
  formatNumber,
  useDashboardStore,
} from '@/lib/analytics-store';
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

interface SecurityPaymentsResp {
  threshold: number;
  summary: {
    total: number;
    failed: number;
    badSig: number;
    failRate: number;
  };
  daily: Array<{
    day: string;
    total: number;
    failed: number;
    badSig: number;
    failRate: number;
  }>;
  reasons: Array<{ reason: string; count: number }>;
}

interface SecurityLoginsResp {
  heat: Array<{ dow: number; hour: number; failed: number }>;
  totalFailed: number;
  topIps: Array<{
    ip: string;
    total: number;
    failed: number;
    emails: number;
    burst: number;
    failRate: number;
    firstAt: string;
    lastAt: string;
    flag: 'BRUTE_FORCE' | 'SUSPICIOUS';
  }>;
  nightSubnets: Array<{
    subnet: string;
    ips: number;
    logins: number;
    successes: number;
  }>;
}

interface SecurityCancellationsResp {
  mean: number;
  std: number;
  threshold: number;
  rows: Array<{
    day: string;
    total: number;
    cancelled: number;
    rate: number;
    anomaly: boolean;
  }>;
}

interface ReferralFraudResp {
  referrers: Array<{
    referrerId: number;
    username: string;
    fullName: string;
    clicks: number;
    ips: number;
    maxPerIp: number;
    registered: number;
    converted: number;
    rejected: number;
    clicksPerIp: number;
    cr: number;
    flag: 'DANGER' | 'WARN' | 'OK';
    reason: string;
  }>;
}

const DOW_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const HOURS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}h`);
const fetcher = <T,>(url: string) => api.get<T>(url);

export default function DashboardSecurityPage() {
  const filter = useDashboardStore((s) => s.filter);
  const [drillTarget, setDrillTarget] = useState<OrderDrillTarget | null>(null);

  const qs = buildAnalyticsQuery(filter);

  const { data: payData, isLoading: payLoading } = useSWR<SecurityPaymentsResp>(
    `/admin/analytics/security/payments${qs}`,
    fetcher,
  );
  const { data: loginData, isLoading: loginLoading } = useSWR<SecurityLoginsResp>(
    `/admin/analytics/security/logins${qs}`,
    fetcher,
  );
  const { data: cancelData, isLoading: cancelLoading } =
    useSWR<SecurityCancellationsResp>(
      `/admin/analytics/security/cancellations${qs}`,
      fetcher,
    );
  const { data: refData, isLoading: refLoading } = useSWR<ReferralFraudResp>(
    `/admin/analytics/security/referral-fraud${qs}`,
    fetcher,
  );

  // 1. Gauge tỷ lệ lỗi thanh toán
  const gaugeOption = useMemo<EChartsOption>(() => {
    const rate = Number((payData?.summary.failRate ?? 0).toFixed(2));
    return {
      tooltip: {
        formatter: () =>
          `Tỷ lệ lỗi thanh toán: <b>${rate}%</b><br/>Thất bại: ${formatNumber(payData?.summary.failed ?? 0)} / ${formatNumber(payData?.summary.total ?? 0)}<br/>Sai chữ ký: ${formatNumber(payData?.summary.badSig ?? 0)}`,
      },
      series: [
        {
          type: 'gauge',
          min: 0,
          max: 20,
          splitNumber: 4,
          radius: '92%',
          center: ['50%', '58%'],
          startAngle: 200,
          endAngle: -20,
          axisLine: {
            lineStyle: {
              width: 14,
              color: [
                [0.25, '#16a34a'], // 0 - 5%
                [0.5, '#f59e0b'], // 5 - 10%
                [1, '#dc2626'], // 10 - 20%
              ],
            },
          },
          pointer: { width: 5, length: '62%' },
          axisTick: { distance: -14, length: 5, lineStyle: { color: '#fff', width: 1 } },
          splitLine: { distance: -14, length: 14, lineStyle: { color: '#fff', width: 2 } },
          axisLabel: {
            distance: 18,
            fontSize: 10,
            formatter: (v: number) => `${v}%`,
          },
          detail: {
            valueAnimation: true,
            fontSize: 24,
            fontWeight: 700,
            offsetCenter: [0, '35%'],
            formatter: '{value}%',
            color: rate >= 10 ? '#dc2626' : rate >= 5 ? '#d97706' : '#15803d',
          },
          data: [{ value: rate, name: 'Tỷ lệ lỗi TT' }],
          title: { fontSize: 12, offsetCenter: [0, '60%'], color: '#64748b' },
        },
      ],
    };
  }, [payData]);

  // 2. Line tỷ lệ lỗi thanh toán theo ngày (markLine ngưỡng 5%)
  const payDailyOption = useMemo<EChartsOption>(() => {
    const rows = payData?.daily ?? [];
    const threshold = payData?.threshold ?? 5;
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const r = rows[list[0]?.dataIndex ?? 0];
          if (!r) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">Ngày ${r.day}</div>`,
            `<div>Tỷ lệ lỗi: <b style="color:${r.failRate > threshold ? '#dc2626' : '#15803d'}">${r.failRate.toFixed(2)}%</b> (ngưỡng ${threshold}%)</div>`,
            `<div>Thất bại / Tổng: <b>${r.failed}</b> / <b>${r.total}</b></div>`,
            `<div>Sai chữ ký webhook: <b style="color:#dc2626">${r.badSig}</b></div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 48, right: 44, top: 36, bottom: 52 },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 8 }],
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.day),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Tỷ lệ (%)',
          axisLabel: { fontSize: 11, formatter: (v: number) => `${v}%` },
        },
        {
          type: 'value',
          name: 'Sai chữ ký',
          minInterval: 1,
          splitLine: { show: false },
          axisLabel: { fontSize: 11 },
        },
      ],
      series: [
        {
          name: 'Tỷ lệ lỗi (%)',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          lineStyle: { width: 2, color: '#ea580c' },
          itemStyle: { color: '#ea580c' },
          data: rows.map((r) => Number(r.failRate.toFixed(2))),
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#dc2626', type: 'dashed', width: 1.5 },
            label: { formatter: `Ngưỡng ${threshold}%`, position: 'insideEndTop', fontSize: 11 },
            data: [{ yAxis: threshold }],
          },
        },
        {
          name: 'Lỗi chữ ký',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 14,
          itemStyle: { color: '#dc2626', opacity: 0.75 },
          data: rows.map((r) => r.badSig),
        },
      ],
    };
  }, [payData]);

  // 3. Bar phân bổ lý do thanh toán thất bại
  const payReasonOption = useMemo<EChartsOption>(() => {
    const reasons = [...(payData?.reasons ?? [])].reverse();
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 130, right: 24, top: 10, bottom: 24 },
      xAxis: { type: 'value', axisLabel: { fontSize: 11 } },
      yAxis: {
        type: 'category',
        data: reasons.map((r) => r.reason),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          name: 'Số lượt',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: '#f97316', borderRadius: [0, 4, 4, 0] },
          data: reasons.map((r) => r.count),
        },
      ],
    };
  }, [payData?.reasons]);

  // 4. Heatmap đăng nhập thất bại (Giờ × Thứ trong tuần)
  const heatmapOption = useMemo<EChartsOption>(() => {
    const map = new Map<string, number>();
    for (const h of loginData?.heat ?? []) {
      map.set(`${h.hour}-${h.dow}`, h.failed);
    }
    const points: Array<[number, number, number]> = [];
    let maxVal = 1;
    for (let dow = 0; dow < 7; dow++) {
      for (let hour = 0; hour < 24; hour++) {
        const val = map.get(`${hour}-${dow}`) ?? 0;
        if (val > maxVal) maxVal = val;
        points.push([hour, dow, val]);
      }
    }
    return {
      tooltip: {
        position: 'top',
        formatter: (p: any) => {
          const [hour, dow, val] = p.data as [number, number, number];
          return `<b>${DOW_LABELS[dow]} · ${HOURS[hour]}</b><br/>Đăng nhập thất bại: <b>${formatNumber(val)}</b> lượt`;
        },
      },
      grid: { left: 42, right: 20, top: 16, bottom: 64 },
      xAxis: {
        type: 'category',
        data: HOURS,
        splitArea: { show: true },
        axisLabel: { fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: DOW_LABELS,
        splitArea: { show: true },
        axisLabel: { fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: maxVal,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 6,
        inRange: {
          color: ['#f8fafc', '#fef3c7', '#fb923c', '#ef4444', '#991b1b'],
        },
        textStyle: { fontSize: 11 },
      },
      series: [
        {
          name: 'Đăng nhập sai',
          type: 'heatmap',
          data: points,
          emphasis: {
            itemStyle: { shadowBlur: 6, shadowColor: 'rgba(0,0,0,0.35)' },
          },
        },
      ],
    };
  }, [loginData?.heat]);

  // 5. Line tỷ lệ hủy đơn + markArea bất thường (mean + 2σ)
  const cancelOption = useMemo<EChartsOption>(() => {
    const rows = cancelData?.rows ?? [];
    const mean = Number((cancelData?.mean ?? 0).toFixed(2));
    const threshold = Number((cancelData?.threshold ?? 0).toFixed(2));
    const maxRate = Math.max(threshold + 5, ...rows.map((r) => r.rate), 10);

    // Tạo markArea cho từng ngày bất thường + vùng trên ngưỡng mean+2σ
    const anomalyAreas = rows
      .filter((r) => r.anomaly)
      .map((r) => [
        {
          xAxis: r.day,
          yAxis: threshold,
          itemStyle: { color: 'rgba(220, 38, 38, 0.18)' },
        },
        { xAxis: r.day, yAxis: Math.ceil(maxRate) },
      ]);

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const r = rows[list[0]?.dataIndex ?? 0];
          if (!r) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px">Ngày ${r.day} ${r.anomaly ? '<span style="color:#dc2626">[BẤT THƯỜNG]</span>' : ''}</div>`,
            `<div>Tỷ lệ hủy: <b>${r.rate.toFixed(2)}%</b> (ngưỡng μ+2σ: ${threshold}%)</div>`,
            `<div>Đơn hủy / Tổng đơn: <b>${r.cancelled}</b> / <b>${r.total}</b></div>`,
          ].join('');
        },
      },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 48, right: 24, top: 36, bottom: 52 },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 8 }],
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.day),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: 'Tỷ lệ hủy (%)',
        max: Math.ceil(maxRate),
        axisLabel: { fontSize: 11, formatter: (v: number) => `${v}%` },
      },
      series: [
        {
          name: 'Tỷ lệ hủy đơn (%)',
          type: 'line',
          smooth: true,
          symbolSize: (val: any, params: any) =>
            rows[params.dataIndex]?.anomaly ? 9 : 4,
          lineStyle: { width: 2, color: '#6366f1' },
          itemStyle: {
            color: (params: any) =>
              rows[params.dataIndex]?.anomaly ? '#dc2626' : '#6366f1',
          },
          data: rows.map((r) => Number(r.rate.toFixed(2))),
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              {
                yAxis: mean,
                lineStyle: { color: '#64748b', type: 'dotted' },
                label: { formatter: `TB μ = ${mean}%`, position: 'insideEndBottom', fontSize: 10 },
              },
              {
                yAxis: threshold,
                lineStyle: { color: '#dc2626', type: 'dashed', width: 1.5 },
                label: { formatter: `Ngưỡng μ+2σ = ${threshold}%`, position: 'insideEndTop', fontSize: 11 },
              },
            ],
          },
          markArea: {
            silent: true,
            data: [
              [
                {
                  yAxis: threshold,
                  itemStyle: { color: 'rgba(239, 68, 68, 0.08)' },
                  name: 'Vùng bất thường (> μ + 2σ)',
                },
                { yAxis: Math.ceil(maxRate) },
              ],
              ...(anomalyAreas as any),
            ],
          },
        },
      ],
    };
  }, [cancelData]);

  const anomalyDays = (cancelData?.rows ?? []).filter((r) => r.anomaly).length;
  const bruteCount = (loginData?.topIps ?? []).filter(
    (ip) => ip.flag === 'BRUTE_FORCE',
  ).length;
  const fraudRefCount = (refData?.referrers ?? []).filter(
    (r) => r.flag === 'DANGER',
  ).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          An toàn vận hành & Phát hiện bất thường
        </h1>
        <p className="text-sm text-muted-foreground">
          Giám sát tỷ lệ lỗi thanh toán/chữ ký webhook, brute-force đăng nhập, đột biến hủy đơn (&gt; μ + 2σ) và gian lận click referral ảo.
        </p>
      </div>

      {/* 4 chỉ số cảnh báo an toàn */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Lỗi thanh toán / Sai chữ ký</span>
              <CreditCard className="h-4 w-4 text-orange-600" />
            </div>
            <div className="mt-1 text-xl font-bold">
              {(payData?.summary.failRate ?? 0).toFixed(2)}%
            </div>
            <p className="text-[11px] text-muted-foreground">
              {formatNumber(payData?.summary.failed ?? 0)} lỗi ·{' '}
              <span className="font-medium text-rose-600">
                {formatNumber(payData?.summary.badSig ?? 0)} sai chữ ký
              </span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>IP nghi vấn Brute-force</span>
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-rose-600">
              {bruteCount} IP
            </div>
            <p className="text-[11px] text-muted-foreground">
              Tổng {formatNumber(loginData?.totalFailed ?? 0)} lượt đăng nhập thất bại
            </p>
          </CardContent>
        </Card>
        <Card
          className="cursor-pointer transition hover:border-primary/60"
          onClick={() =>
            setDrillTarget({
              title: 'Đơn hàng đã hủy & hoàn tiền',
              status: 'CANCELLED_REFUNDED',
            })
          }
          title="Nhấn để xem danh sách đơn hủy & hoàn tiền"
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Ngày hủy đơn vượt μ+2σ</span>
              <AlertOctagon className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-1 text-xl font-bold">
              {anomalyDays} ngày
            </div>
            <p className="text-[11px] text-muted-foreground">
              Ngưỡng: {(cancelData?.threshold ?? 0).toFixed(1)}% · Nhấn xem đơn →
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Referrer nghi vấn click ảo</span>
              <Link2 className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-rose-600">
              {fraudRefCount} tài khoản
            </div>
            <p className="text-[11px] text-muted-foreground">
              Click/IP cao bất thường, CR ≈ 0%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Hàng 1: Gauge + Line lỗi thanh toán theo ngày */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <ChartCard
          title="Gauge tỷ lệ lỗi thanh toán"
          description="Vùng xanh ≤5% (an toàn), vàng 5–10% (cảnh báo), đỏ >10%."
          loading={payLoading}
          isEmpty={!payData?.summary.total}
        >
          <EChartBox option={gaugeOption} height={260} />
          {(payData?.reasons?.length ?? 0) > 0 && (
            <div className="mt-2 border-t pt-3">
              <div className="mb-1 text-xs font-medium text-muted-foreground">
                Phân bổ lý do thất bại
              </div>
              <EChartBox option={payReasonOption} height={150} />
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Tỷ lệ lỗi thanh toán & sai chữ ký theo ngày"
          description="Đường đứt đỏ = ngưỡng cảnh báo 5%; cột đỏ = giao dịch sai chữ ký HMAC/webhook."
          loading={payLoading}
          isEmpty={!payData?.daily?.length}
          className="xl:col-span-2"
          onExportCsv={() =>
            exportToCsv(
              'an-toan-thanh-toan.csv',
              [
                { header: 'Ngày', accessor: (r) => r.day },
                { header: 'Tổng giao dịch', accessor: (r) => r.total },
                { header: 'Thất bại', accessor: (r) => r.failed },
                { header: 'Tỷ lệ lỗi (%)', accessor: (r) => r.failRate.toFixed(2) },
                { header: 'Sai chữ ký', accessor: (r) => r.badSig },
              ],
              payData?.daily ?? [],
            )
          }
        >
          <EChartBox option={payDailyOption} height={420} />
        </ChartCard>
      </div>

      {/* Hàng 2: Heatmap đăng nhập thất bại + Line tỷ lệ hủy đơn có markArea */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Heatmap đăng nhập thất bại (Giờ × Thứ trong tuần)"
          description="Phát hiện khung giờ bị dò mật khẩu hoặc truy cập bất thường lúc 2–4h sáng."
          loading={loginLoading}
          isEmpty={!loginData?.heat?.length}
          onExportCsv={() =>
            exportToCsv(
              'heatmap-dang-nhap-sai.csv',
              [
                { header: 'Thứ', accessor: (r) => DOW_LABELS[r.dow] ?? r.dow },
                { header: 'Giờ', accessor: (r) => HOURS[r.hour] ?? r.hour },
                { header: 'Số lượt sai', accessor: (r) => r.failed },
              ],
              loginData?.heat ?? [],
            )
          }
        >
          <EChartBox option={heatmapOption} height={360} />
        </ChartCard>

        <ChartCard
          title="Tỷ lệ hủy đơn theo ngày & Vùng bất thường (μ + 2σ)"
          description="Các điểm đỏ nằm trong vùng tô hồng vượt ngưỡng mean + 2 độ lệch chuẩn."
          loading={cancelLoading}
          isEmpty={!cancelData?.rows?.length}
          onExportCsv={() =>
            exportToCsv(
              'ty-le-huy-don.csv',
              [
                { header: 'Ngày', accessor: (r) => r.day },
                { header: 'Tổng đơn', accessor: (r) => r.total },
                { header: 'Đơn hủy', accessor: (r) => r.cancelled },
                { header: 'Tỷ lệ hủy (%)', accessor: (r) => r.rate.toFixed(2) },
                { header: 'Bất thường', accessor: (r) => (r.anomaly ? 'CÓ' : 'KHÔNG') },
              ],
              cancelData?.rows ?? [],
            )
          }
        >
          <EChartBox option={cancelOption} height={360} />
        </ChartCard>
      </div>

      {/* Hàng 3: Bảng IP nghi vấn & Bảng Referral click ảo */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartCard
          title="Top IP nghi vấn đăng nhập bất thường"
          description="Cảnh báo IP có mật độ sai mật khẩu cao trong cửa sổ 10 phút (brute-force) và dải IP truy cập 2–4h sáng."
          loading={loginLoading}
          isEmpty={!loginData?.topIps?.length && !loginData?.nightSubnets?.length}
          onExportCsv={() =>
            exportToCsv(
              'ip-nghi-van.csv',
              [
                { header: 'IP', accessor: (r) => r.ip },
                { header: 'Tổng thử', accessor: (r) => r.total },
                { header: 'Thất bại', accessor: (r) => r.failed },
                { header: 'Đỉnh 10 phút', accessor: (r) => r.burst },
                { header: 'Số email', accessor: (r) => r.emails },
                { header: 'Mức cảnh báo', accessor: (r) => r.flag },
              ],
              loginData?.topIps ?? [],
            )
          }
        >
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Địa chỉ IP</TableHead>
                    <TableHead className="text-right">Sai / Tổng</TableHead>
                    <TableHead className="text-right">Đỉnh 10p</TableHead>
                    <TableHead className="text-right">Emails</TableHead>
                    <TableHead>Cảnh báo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(loginData?.topIps ?? []).map((ip) => (
                    <TableRow key={ip.ip}>
                      <TableCell className="font-mono text-xs font-medium">
                        {ip.ip}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        <span className="font-semibold text-rose-600">
                          {ip.failed}
                        </span>{' '}
                        / {ip.total}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold">
                        {ip.burst}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {ip.emails}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            ip.flag === 'BRUTE_FORCE'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }
                        >
                          {ip.flag === 'BRUTE_FORCE' ? 'Brute-force' : 'Nghi vấn'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {(loginData?.nightSubnets?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs">
                <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-amber-900">
                  <Moon className="h-3.5 w-3.5" />
                  Dải IP lạ hoạt động tập trung 02:00 – 04:59 sáng
                </div>
                <div className="flex flex-wrap gap-2">
                  {loginData!.nightSubnets.map((s) => (
                    <Badge
                      key={s.subnet}
                      variant="outline"
                      className="bg-white font-mono text-[11px] text-amber-900 border-amber-300"
                    >
                      {s.subnet}: {s.logins} lượt ({s.ips} IP, {s.successes} thành công)
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Phát hiện Referral click ảo"
          description="Cảnh báo tài khoản có tỷ lệ Click / IP bất thường và tỷ lệ chuyển đổi (CR) bằng 0."
          loading={refLoading}
          isEmpty={!refData?.referrers?.length}
          onExportCsv={() =>
            exportToCsv(
              'referral-fraud.csv',
              [
                { header: 'Username', accessor: (r) => r.username },
                { header: 'Họ tên', accessor: (r) => r.fullName },
                { header: 'Tổng click', accessor: (r) => r.clicks },
                { header: 'Số IP duy nhất', accessor: (r) => r.ips },
                { header: 'Click / IP', accessor: (r) => r.clicksPerIp.toFixed(2) },
                { header: 'Max click / 1 IP', accessor: (r) => r.maxPerIp },
                { header: 'Đăng ký', accessor: (r) => r.registered },
                { header: 'Chuyển đổi', accessor: (r) => r.converted },
                { header: 'CR (%)', accessor: (r) => r.cr.toFixed(2) },
                { header: 'Trạng thái', accessor: (r) => r.flag },
                { header: 'Lý do', accessor: (r) => r.reason },
              ],
              refData?.referrers ?? [],
            )
          }
        >
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Referrer</TableHead>
                  <TableHead className="text-right">Clicks</TableHead>
                  <TableHead className="text-right">IPs (C/IP)</TableHead>
                  <TableHead className="text-right">Chuyển đổi</TableHead>
                  <TableHead>Cảnh báo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(refData?.referrers ?? []).slice(0, 12).map((r) => (
                  <TableRow key={r.referrerId}>
                    <TableCell className="text-xs">
                      <div className="font-medium">@{r.username}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {r.fullName}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold">
                      {formatNumber(r.clicks)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      <div>{formatNumber(r.ips)} IP</div>
                      <div
                        className={`text-[11px] ${
                          r.clicksPerIp >= 5
                            ? 'font-semibold text-rose-600'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {r.clicksPerIp.toFixed(1)} click/IP
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      <div>
                        {r.converted} / {r.registered}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        CR {r.cr.toFixed(2)}%
                      </div>
                    </TableCell>
                    <TableCell>
                      {r.flag === 'DANGER' ? (
                        <Badge
                          variant="outline"
                          className="bg-rose-50 text-rose-700 border-rose-200"
                          title={r.reason}
                        >
                          Click ảo
                        </Badge>
                      ) : r.flag === 'WARN' ? (
                        <Badge
                          variant="outline"
                          className="bg-amber-50 text-amber-800 border-amber-200"
                          title={r.reason}
                        >
                          Nghi vấn
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-200"
                        >
                          Bình thường
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </ChartCard>
      </div>

      <OrderDrillDrawer
        target={drillTarget}
        onClose={() => setDrillTarget(null)}
      />
    </div>
  );
}
