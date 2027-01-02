'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import type { EChartsOption } from 'echarts';

const ReactECharts = dynamic(() => import('echarts-for-react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[220px] w-full animate-pulse items-center justify-center rounded-lg bg-muted/40 text-xs text-muted-foreground">
      Đang tải biểu đồ...
    </div>
  ),
});

export interface EChartBoxProps {
  option: EChartsOption;
  height?: number | string;
  onEvents?: Record<string, (params: any) => void>;
  notMerge?: boolean;
  className?: string;
}

export function EChartBox({
  option,
  height = 360,
  onEvents,
  notMerge = true,
  className,
}: EChartBoxProps) {
  return (
    <div className={className} style={{ width: '100%', height }}>
      <ReactECharts
        option={option}
        style={{ width: '100%', height: '100%' }}
        onEvents={onEvents}
        notMerge={notMerge}
        lazyUpdate
      />
    </div>
  );
}

let vietnamMapPromise: Promise<boolean> | null = null;
let vietnamMapRegistered = false;

export function useVietnamMapReady(): boolean {
  const [ready, setReady] = useState(vietnamMapRegistered);

  useEffect(() => {
    if (vietnamMapRegistered) {
      setReady(true);
      return;
    }
    if (!vietnamMapPromise) {
      vietnamMapPromise = (async () => {
        const [echarts, res] = await Promise.all([
          import('echarts'),
          fetch('/geo/vietnam.json'),
        ]);
        if (!res.ok) throw new Error('Không tải được bản đồ Việt Nam');
        const geojson = await res.json();
        echarts.registerMap('vietnam', geojson);
        vietnamMapRegistered = true;
        return true;
      })().catch(() => {
        vietnamMapPromise = null;
        return false;
      });
    }
    let mounted = true;
    vietnamMapPromise.then((ok) => {
      if (mounted && ok) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return ready;
}
