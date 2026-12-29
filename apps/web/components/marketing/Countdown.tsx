'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface CountdownProps {
  endsAt: string | Date;
  onExpire?: () => void;
  variant?: 'light' | 'dark' | 'compact';
  className?: string;
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function getTimeLeft(endsAtMs: number): TimeParts {
  const diff = Math.max(0, endsAtMs - Date.now());
  if (diff === 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, expired: false };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function Countdown({
  endsAt,
  onExpire,
  variant = 'dark',
  className,
}: CountdownProps) {
  const endsAtMs = typeof endsAt === 'string' ? new Date(endsAt).getTime() : endsAt.getTime();
  const [mounted, setMounted] = useState(false);
  const [time, setTime] = useState<TimeParts>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    expired: false,
  });

  useEffect(() => {
    setMounted(true);
    const update = () => {
      const next = getTimeLeft(endsAtMs);
      setTime(next);
      if (next.expired && onExpire) {
        onExpire();
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [endsAtMs, onExpire]);

  const boxClass =
    variant === 'light'
      ? 'bg-white text-foreground border border-border'
      : 'bg-foreground text-white';

  const sepClass = variant === 'light' ? 'text-white/80' : 'text-muted-foreground';

  if (variant === 'compact') {
    return (
      <span
        className={cn('inline-flex items-center gap-1 tabular-price text-xs font-semibold', className)}
        aria-live="off"
      >
        {mounted ? (
          time.expired ? (
            'Đã kết thúc'
          ) : (
            <>
              {time.days > 0 ? `${time.days}n ` : ''}
              {pad(time.hours)}:{pad(time.minutes)}:{pad(time.seconds)}
            </>
          )
        ) : (
          '--:--:--'
        )}
      </span>
    );
  }

  return (
    <div
      className={cn('inline-flex items-center gap-1.5 tabular-price', className)}
      role="timer"
      aria-label="Thời gian còn lại của ưu đãi"
      aria-live="off"
    >
      {mounted && time.expired ? (
        <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
          Đã kết thúc
        </span>
      ) : (
        <>
          {mounted && time.days > 0 && (
            <>
              <span className={cn('min-w-[32px] rounded-md px-1.5 py-1 text-center text-xs font-bold leading-none', boxClass)}>
                {pad(time.days)}n
              </span>
              <span className={cn('text-xs font-bold', sepClass)}>:</span>
            </>
          )}
          <span className={cn('min-w-[28px] rounded-md px-1.5 py-1 text-center text-xs font-bold leading-none', boxClass)}>
            {mounted ? pad(time.hours) : '--'}
          </span>
          <span className={cn('text-xs font-bold', sepClass)}>:</span>
          <span className={cn('min-w-[28px] rounded-md px-1.5 py-1 text-center text-xs font-bold leading-none', boxClass)}>
            {mounted ? pad(time.minutes) : '--'}
          </span>
          <span className={cn('text-xs font-bold', sepClass)}>:</span>
          <span className={cn('min-w-[28px] rounded-md px-1.5 py-1 text-center text-xs font-bold leading-none', boxClass)}>
            {mounted ? pad(time.seconds) : '--'}
          </span>
        </>
      )}
    </div>
  );
}

