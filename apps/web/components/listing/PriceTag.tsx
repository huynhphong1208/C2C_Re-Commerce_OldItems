import { calcDiscountPercent, formatVnd } from '@/lib/format';

interface PriceTagProps {
  price: number;
  originalPrice?: number | null;
  size?: 'sm' | 'md' | 'lg';
}

export function PriceTag({ price, originalPrice, size = 'md' }: PriceTagProps) {
  const discount = calcDiscountPercent(price, originalPrice);

  const mainClass =
    size === 'lg'
      ? 'text-2xl font-bold tracking-tight text-foreground tabular-price'
      : size === 'sm'
      ? 'text-sm font-semibold text-foreground tabular-price'
      : 'text-[15px] font-bold tracking-tight text-foreground tabular-price';

  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={mainClass}>{formatVnd(price)}</span>
      {originalPrice && originalPrice > price && (
        <span className="text-xs text-muted-foreground line-through tabular-price">
          {formatVnd(originalPrice)}
        </span>
      )}
      {discount !== null && (
        <span className="text-[11px] font-semibold text-cta tabular-price">
          -{discount}%
        </span>
      )}
    </div>
  );
}
