import { ORDER_STATUS_LABELS, type OrderStatus } from '@reloop/shared';
import { cn } from '@/lib/utils';

interface OrderStatusBadgeProps {
  status: OrderStatus;
  className?: string;
}

export function OrderStatusBadge({ status, className }: OrderStatusBadgeProps) {
  const meta = ORDER_STATUS_LABELS[status] ?? {
    label: status,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        meta.badgeClass,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

