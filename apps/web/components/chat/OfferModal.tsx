'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Tag } from 'lucide-react';
import { toast } from 'sonner';
import { BR } from '@reloop/shared';
import { api } from '@/lib/api';
import { formatVnd } from '@/lib/format';
import { track } from '@/lib/tracking';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface OfferModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: number;
  listingPrice: number;
}

export function OfferModal({
  open,
  onOpenChange,
  listingId,
  listingPrice,
}: OfferModalProps) {
  const router = useRouter();
  const minOffer = Math.ceil(listingPrice * BR.OFFER.MIN_RATIO);
  const [amount, setAmount] = useState(String(Math.round((listingPrice * 0.85) / 5000) * 5000));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const val = Number(amount);
    if (!Number.isFinite(val) || val < minOffer || val >= listingPrice) {
      setError(`Giá đề nghị phải từ ${formatVnd(minOffer)} và nhỏ hơn ${formatVnd(listingPrice)}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ conversationId: number }>('/offers', {
        listingId,
        amount: val,
      });
      track('make_offer', { listingId, value: val });
      toast.success('Đã gửi đề nghị trả giá tới người bán!');
      onOpenChange(false);
      router.push(`/tai-khoan/tin-nhan?conv=${res.conversationId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đề nghị trả giá');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-primary" />
            Trả giá sản phẩm
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Giá niêm yết: <strong className="text-foreground tabular-price">{formatVnd(listingPrice)}</strong> ·
            Tối thiểu 50% (<span className="tabular-price">{formatVnd(minOffer)}</span>) ·
            Tối đa {BR.OFFER.MAX_PER_24H} lượt/24h.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="offer-amount">Giá bạn muốn mua (₫)</Label>
            <Input
              id="offer-amount"
              type="number"
              step={5000}
              min={minOffer}
              max={listingPrice - 1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="tabular-price"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[0.7, 0.8, 0.9].map((ratio) => {
              const preset = Math.round((listingPrice * ratio) / 5000) * 5000;
              return (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-foreground transition hover:border-primary"
                >
                  {Math.round(ratio * 100)}% ({formatVnd(preset)})
                </button>
              );
            })}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button disabled={busy} onClick={handleSubmit}>
              {busy ? 'Đang gửi...' : 'Gửi đề nghị'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
