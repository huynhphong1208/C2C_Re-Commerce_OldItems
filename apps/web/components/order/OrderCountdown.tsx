'use client';

import { useEffect, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface OrderCountdownProps {
  deadline: string | Date;
  label: string;
  compact?: boolean;
  className?: string;
}

interface LeftState {
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function calcLeft(targetMs: number): LeftState {
  const diff = Math.max(0, targetMs - Date.now());
  if (diff <= 0) {
    return { hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    hours: Math.floor(totalSec / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    expired: false,
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function OrderCountdown({
  deadline,
  label,
  compact = false,
  className,
}: OrderCountdownProps) {
  const targetMs =
    typeof deadline === 'string'
      ? new Date(deadline).getTime()
      : deadline.getTime();
  const [mounted, setMounted] = useState(false);
  const [left, setLeft] = useState<LeftState>({
    hours: 0,
    minutes: 0,
    seconds: 0,
    expired: false,
  });

  useEffect(() => {
    setMounted(true);
    const update = () => setLeft(calcLeft(targetMs));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetMs]);

  const urgent = mounted && !left.expired && left.hours < 6;

  if (compact) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium tabular-price',
          left.expired
            ? 'bg-red-50 text-red-700'
            : urgent
              ? 'bg-amber-50 text-amber-800'
              : 'bg-escrow-soft text-escrow',
          className,
        )}
      >
        {left.expired ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{label}:</span>
        <span>
          {!mounted
            ? '--:--:--'
            : left.expired
              ? 'Đã quá hạn'
              : `${pad(left.hours)}:${pad(left.minutes)}:${pad(left.seconds)}`}
        </span>
      </span>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3',
        left.expired
          ? 'border-red-200 bg-red-50 text-red-800'
          : urgent
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-[#2B6CB0]/20 bg-escrow-soft/70 text-[#1E4E7E]',
        className,
      )}
      role="timer"
      aria-live="off"
    >
      <div className="flex items-center gap-2 text-xs font-medium">
        {left.expired ? (
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{label}</span>
      </div>
      <span className="text-sm font-bold tabular-price">
        {!mounted
          ? '--:--:--'
          : left.expired
            ? 'Đã quá hạn (chờ hệ thống tự xử lý)'
            : `${pad(left.hours)}:${pad(left.minutes)}:${pad(left.seconds)}`}
      </span>
    </div>
  );
}

