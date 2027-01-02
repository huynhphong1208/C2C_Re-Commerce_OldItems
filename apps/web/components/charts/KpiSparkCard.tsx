'use client';

import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EChartBox } from './EChartBox';
import { formatPct } from '@/lib/analytics-store';

interface KpiSparkCardProps {
  title: string;
  valueText: string;
  subText?: string;
  delta?: number | null;
  spark?: number[];
  color?: string;
  icon?: React.ReactNode;
  loading?: boolean;
  onClick?: () => void;
  clickHint?: string;
}

export function KpiSparkCard({
  title,
  valueText,
  subText,
  delta,
  spark = [],
  color = '#16a34a',
  icon,
  loading,
  onClick,
  clickHint,
}: KpiSparkCardProps) {
  const sparkOption = useMemo<EChartsOption>(
    () => ({
      animation: false,
      grid: { left: 2, right: 2, top: 4, bottom: 2 },
      xAxis: { type: 'category', show: false, data: spark.map((_, i) => i) },
      yAxis: { type: 'value', show: false, min: 'dataMin' },
      tooltip: { show: false },
      series: [
        {
          type: 'line',
          data: spark,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2, color },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: `${color}40` },
                { offset: 1, color: `${color}05` },
              ],
            },
          },
        },
      ],
    }),
    [spark, color],
  );

  if (loading) {
    return (
      <Card>
        <CardContent className="space-y-2 p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  const isUp = delta !== null && delta !== undefined && delta > 0;
  const isDown = delta !== null && delta !== undefined && delta < 0;

  return (
    <Card
      onClick={onClick}
      className={
        onClick
          ? 'cursor-pointer transition hover:border-primary/60 hover:shadow-md'
          : undefined
      }
      title={clickHint}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {title}
          </span>
          {icon && <span className="text-muted-foreground">{icon}</span>}
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <div className="truncate text-xl font-bold tracking-tight">
            {valueText}
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
              isUp
                ? 'bg-emerald-50 text-emerald-700'
                : isDown
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {isUp ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : isDown ? (
              <ArrowDownRight className="h-3 w-3" />
            ) : (
              <Minus className="h-3 w-3" />
            )}
            {formatPct(delta)}
          </span>
        </div>

        {subText && (
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {subText}
          </p>
        )}

        {spark.length > 1 && (
          <div className="mt-2">
            <EChartBox option={sparkOption} height={38} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
