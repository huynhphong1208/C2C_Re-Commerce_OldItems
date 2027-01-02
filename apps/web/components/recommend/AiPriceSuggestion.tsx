'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { formatVnd } from '@/lib/format';
import { Button } from '@/components/ui/button';

interface PriceSuggestion {
  low: number;
  mid: number;
  high: number;
  sampleSize: number;
  source: string;
}

interface AiPriceSuggestionProps {
  categoryId?: number;
  brandId?: number;
  conditionGrade: string;
  originalPrice?: number;
  onApply: (suggestedPrice: number) => void;
}

export function AiPriceSuggestion({
  categoryId,
  brandId,
  conditionGrade,
  originalPrice,
  onApply,
}: AiPriceSuggestionProps) {
  const [data, setData] = useState<PriceSuggestion | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!categoryId) {
      setData(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetch('/api/v1/recommend/price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId,
        brandId: brandId || undefined,
        conditionGrade,
        originalPrice: originalPrice && originalPrice > 0 ? originalPrice : undefined,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j?.data) setData(j.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [categoryId, brandId, conditionGrade, originalPrice]);

  if (!categoryId) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-secondary/40 p-4 text-xs text-muted-foreground">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        Chọn danh mục ở Bước 2 để AI phân tích khoảng giá bán phù hợp.
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-primary/30 bg-accent/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Sparkles className="h-4 w-4 text-primary" />
          AI gợi ý khoảng giá
        </span>
        {data && (
          <span className="text-[11px] text-muted-foreground">
            {data.sampleSize > 0
              ? `Dựa trên ${data.sampleSize} đơn đã bán (180 ngày)`
              : 'Ước tính từ giá gốc & tình trạng'}
          </span>
        )}
      </div>

      {loading || !data ? (
        <p className="text-xs text-muted-foreground">Đang tính toán gợi ý giá...</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-card p-2 border border-border">
              <p className="text-[10px] text-muted-foreground">Nhanh bán (P25)</p>
              <p className="font-semibold text-foreground tabular-price">{formatVnd(data.low)}</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-2 border border-primary/40">
              <p className="text-[10px] font-medium text-primary">Đề xuất (Median)</p>
              <p className="font-bold text-primary tabular-price">{formatVnd(data.mid)}</p>
            </div>
            <div className="rounded-lg bg-card p-2 border border-border">
              <p className="text-[10px] text-muted-foreground">Giá cao (P75)</p>
              <p className="font-semibold text-foreground tabular-price">{formatVnd(data.high)}</p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onApply(data.mid)}
            className="bg-card"
          >
            Dùng giá đề xuất ({formatVnd(data.mid)})
          </Button>
        </div>
      )}
    </div>
  );
}
