import { ShieldCheck } from 'lucide-react';
import { BR } from '@reloop/shared';
import { cn } from '@/lib/utils';

interface EscrowBadgeProps {
  variant?: 'compact' | 'card';
  className?: string;
}

export function EscrowBadge({ variant = 'compact', className }: EscrowBadgeProps) {
  if (variant === 'compact') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-[#2B6CB0]/25 bg-escrow-soft px-2.5 py-1 text-xs font-medium text-escrow',
          className,
        )}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        Được bảo vệ bởi ReLoop Escrow
      </span>
    );
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-[#2B6CB0]/20 bg-escrow-soft/70 p-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-escrow/10 text-escrow">
          <ShieldCheck className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Được bảo vệ bởi ReLoop Escrow
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Tiền thanh toán được sàn giữ hộ an toàn. Người bán chỉ nhận tiền sau khi
            bạn xác nhận hài lòng hoặc hết {BR.INSPECTION_HOURS} giờ kiểm hàng không
            phát sinh khiếu nại.
          </p>
        </div>
      </div>
    </div>
  );
}

