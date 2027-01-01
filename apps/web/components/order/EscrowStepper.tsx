import {
  AlertTriangle,
  Check,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { OrderStatus } from '@reloop/shared';
import { cn } from '@/lib/utils';

interface EscrowStepperProps {
  status: OrderStatus;
  className?: string;
}

const STEPS = [
  { key: 'paid', label: 'Thanh toán & Ký quỹ', desc: 'Tiền giữ tại Escrow', icon: ShieldCheck },
  { key: 'shipped', label: 'Người bán gửi hàng', desc: 'Tối đa 48 giờ', icon: Truck },
  { key: 'delivered', label: 'Đã giao hàng', desc: 'Bàn giao thành công', icon: PackageCheck },
  { key: 'inspect', label: 'Kiểm hàng 72h', desc: 'Đúng mô tả mới duyệt', icon: Check },
  { key: 'released', label: 'Giải ngân ví', desc: 'Hoàn tất ký quỹ', icon: Wallet },
] as const;

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'PENDING_PAYMENT':
      return -1;
    case 'PAID_HELD':
      return 0;
    case 'SHIPPED':
      return 1;
    case 'DELIVERED':
    case 'DISPUTED':
      return 3;
    case 'COMPLETED':
      return 4;
    case 'RELEASED':
      return 5;
    default:
      return -1;
  }
}

export function EscrowStepper({ status, className }: EscrowStepperProps) {
  if (
    status === 'CANCELLED' ||
    status === 'CANCELLED_REFUNDED' ||
    status === 'REFUNDED' ||
    status === 'PARTIAL_REFUND' ||
    status === 'DISPUTED'
  ) {
    const isDisputed = status === 'DISPUTED';
    const isPartial = status === 'PARTIAL_REFUND';
    const BannerIcon = isDisputed
      ? AlertTriangle
      : status === 'CANCELLED'
        ? XCircle
        : RotateCcw;

    return (
      <div
        className={cn(
          'rounded-xl border p-4',
          isDisputed
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : isPartial
              ? 'border-purple-200 bg-purple-50 text-purple-900'
              : 'border-red-200 bg-red-50 text-red-900',
          className,
        )}
      >
        <div className="flex items-start gap-3">
          <BannerIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">
              {isDisputed
                ? 'Đơn hàng đang trong quá trình khiếu nại — Tiền ký quỹ bị đóng băng'
                : status === 'CANCELLED'
                  ? 'Đơn hàng đã hủy trước khi thanh toán'
                  : status === 'CANCELLED_REFUNDED'
                    ? 'Đơn hàng đã hủy & hoàn tiền 100% về ví người mua'
                    : isPartial
                      ? 'Khiếu nại đã được phân xử: Hoàn tiền một phần'
                      : 'Khiếu nại đã được phân xử: Hoàn tiền 100% cho người mua'}
            </p>
            <p className="mt-1 text-xs opacity-90">
              {isDisputed
                ? 'ReLoop Escrow tạm dừng giải ngân cho đến khi hai bên thống nhất hoặc Admin đưa ra quyết định phân xử.'
                : status === 'CANCELLED'
                  ? 'Sản phẩm đã được mở khóa trở lại trên sàn.'
                  : 'Mọi biến động tiền đều đã được ghi nhận cân bằng trong sổ cái kép ReLoop.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeIdx = getStepIndex(status);

  return (
    <div
      className={cn('rounded-xl border border-border bg-card p-4 md:p-5', className)}
      aria-label="Tiến trình ký quỹ Escrow"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:gap-2">
        {STEPS.map((step, idx) => {
          const done = status === 'RELEASED' ? true : idx < activeIdx;
          const current = status !== 'RELEASED' && idx === activeIdx;
          const StepIcon = step.icon;

          return (
            <div key={step.key} className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:text-center">
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'hidden sm:block absolute left-[calc(50%+20px)] right-[calc(-50%+20px)] top-5 h-0.5',
                    done ? 'bg-primary' : 'bg-border',
                  )}
                  aria-hidden="true"
                />
              )}
              <div
                className={cn(
                  'relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                  done
                    ? 'border-primary bg-primary text-primary-foreground'
                    : current
                      ? 'border-escrow bg-escrow-soft text-escrow motion-safe:animate-pulse'
                      : 'border-border bg-background text-muted-foreground',
                )}
              >
                {done ? (
                  <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  <StepIcon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 sm:mt-1">
                <p
                  className={cn(
                    'text-xs font-semibold leading-tight',
                    done
                      ? 'text-primary'
                      : current
                        ? 'text-escrow'
                        : 'text-muted-foreground',
                  )}
                >
                  {step.label}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {step.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

