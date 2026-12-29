'use client';

import { CheckCircle2, Loader2, Tag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api, ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

export interface AvailableVoucher {
  id: number;
  code: string;
  name: string;
  type: 'PERCENT' | 'FIXED' | 'FREESHIP';
  scope: 'PLATFORM' | 'SHOP';
  value: number;
  maxDiscount: number | null;
  minOrder: number;
  remainingUses?: number;
  endsAt: string;
}

export interface VoucherQuoteResult {
  valid: boolean;
  voucherId?: number;
  discount: number;
  reason?: string;
}

interface VoucherInputProps {
  subtotal: number;
  shippingFee?: number;
  sellerId?: number;
  appliedCode?: string | null;
  appliedDiscount?: number;
  onQuote?: (code: string) => Promise<VoucherQuoteResult>;
  onApply: (result: { code: string; discount: number; voucherId?: number } | null) => void;
  className?: string;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function VoucherInput({
  subtotal,
  shippingFee = 0,
  sellerId,
  appliedCode,
  appliedDiscount = 0,
  onQuote,
  onApply,
  className,
}: VoucherInputProps) {
  const [code, setCode] = useState(appliedCode ?? '');
  const [available, setAvailable] = useState<AvailableVoucher[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<AvailableVoucher[]>('/vouchers/available', { skipAuthRefresh: true })
      .then((list) => {
        if (active && Array.isArray(list)) setAvailable(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const applyCode = async (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      setErrorMsg('Vui lòng nhập mã giảm giá');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const result = onQuote
        ? await onQuote(normalized)
        : await api.post<VoucherQuoteResult>('/vouchers/quote', {
            code: normalized,
            subtotal,
            shippingFee,
            sellerId,
          });

      if (!result.valid) {
        setErrorMsg(result.reason || 'Mã giảm giá không hợp lệ');
        return;
      }

      setCode(normalized);
      setShowList(false);
      onApply({
        code: normalized,
        discount: result.discount,
        voucherId: result.voucherId,
      });
      track(TRACK_EVENTS.VOUCHER_APPLY, {
        code: normalized,
        value: result.discount,
      });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.statusCode === 401) {
          setErrorMsg('Vui lòng đăng nhập để áp dụng mã giảm giá');
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg('Không thể kiểm tra mã giảm giá, vui lòng thử lại');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    setCode('');
    setErrorMsg(null);
    onApply(null);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between">
        <label
          htmlFor="reloop-voucher-input"
          className="flex items-center gap-1.5 text-sm font-medium text-foreground"
        >
          <Tag className="h-4 w-4 text-primary" aria-hidden="true" />
          Mã giảm giá
        </label>
        {available.length > 0 && !appliedCode && (
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            className="text-xs font-medium text-primary hover:underline"
          >
            {showList ? 'Ẩn danh sách' : `Xem ${available.length} mã có sẵn`}
          </button>
        )}
      </div>

      {appliedCode ? (
        <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-accent/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <span className="font-semibold text-primary">{appliedCode}</span>
              <span className="ml-2 text-xs text-muted-foreground tabular-price">
                Giảm {formatVnd(appliedDiscount)}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemove}
            aria-label="Gỡ mã giảm giá"
            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Input
            id="reloop-voucher-input"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void applyCode(code);
              }
            }}
            placeholder="Nhập mã (vd: XANH20)"
            className="min-h-[44px] rounded-xl uppercase"
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? 'voucher-error-msg' : undefined}
          />
          <Button
            type="button"
            onClick={() => void applyCode(code)}
            disabled={loading}
            className="min-h-[44px] shrink-0 rounded-xl bg-primary px-4 text-primary-foreground hover:bg-primary-hover"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              'Áp dụng'
            )}
          </Button>
        </div>
      )}

      {errorMsg && (
        <p id="voucher-error-msg" role="alert" className="text-xs font-medium text-destructive">
          {errorMsg}
        </p>
      )}

      {showList && available.length > 0 && !appliedCode && (
        <div className="grid gap-2 pt-1">
          {available.map((v) => {
            const eligible = subtotal >= v.minOrder;
            return (
              <div
                key={v.id}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-xl border bg-card p-3 transition-colors',
                  eligible ? 'border-border hover:border-primary/40' : 'border-border/60 opacity-65',
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-bold tracking-wide text-primary">
                      {v.code}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {v.type === 'FREESHIP' ? 'Freeship' : v.type === 'PERCENT' ? `-${v.value}%` : `-${formatVnd(v.value)}`}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-foreground">{v.name}</p>
                  <p className="text-[11px] text-muted-foreground tabular-price">
                    Đơn tối thiểu {formatVnd(v.minOrder)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={eligible ? 'default' : 'outline'}
                  disabled={!eligible || loading}
                  onClick={() => void applyCode(v.code)}
                  className="min-h-[36px] shrink-0 rounded-lg"
                >
                  Dùng mã
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

