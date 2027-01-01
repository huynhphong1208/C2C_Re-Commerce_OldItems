'use client';

import { useState } from 'react';
import { Star, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface ReviewFormProps {
  orderId: number;
  onSuccess?: () => void;
}

/**
 * Component đánh giá 2 chiều (BR-60/61) – TV1 nhúng vào trang chi tiết đơn mua/bán.
 */
export function ReviewForm({ orderId, onSuccess }: ReviewFormProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const next = [...images];
      for (const file of Array.from(files)) {
        if (next.length >= 5) break;
        const form = new FormData();
        form.append('file', file);
        const res = await api.post<{ url: string }>('/uploads', form);
        next.push(res.url);
      }
      setImages(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Tải ảnh thất bại');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/reviews', {
        orderId,
        rating,
        comment: comment.trim() || undefined,
        images: images.length > 0 ? images : undefined,
      });
      setDone(true);
      onSuccess?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đánh giá');
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-xl border border-primary/30 bg-accent p-4 text-sm font-medium text-accent-foreground">
        Cảm ơn bạn đã đánh giá! Điểm uy tín đã được cập nhật{images.length > 0 ? ' (+5 Điểm Xanh)' : ''}.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-foreground">Đánh giá giao dịch</p>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              aria-label={`${star} sao`}
              className="cursor-pointer rounded p-1 transition hover:scale-110"
            >
              <Star
                className={`h-6 w-6 ${
                  star <= rating ? 'fill-amber-400 text-amber-400' : 'text-border'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <Textarea
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Nhận xét về chất lượng sản phẩm, đóng gói hoặc tốc độ giao hàng..."
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary">
          <Upload className="h-3.5 w-3.5" />
          {uploading ? 'Đang tải...' : 'Thêm ảnh (+5 Điểm Xanh)'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            disabled={uploading || images.length >= 5}
            onChange={(e) => handleUpload(e.target.files)}
          />
        </label>
        {images.map((url, idx) => (
          <img
            key={url + idx}
            src={url}
            alt=""
            className="h-10 w-10 rounded-md border border-border object-cover"
          />
        ))}
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <Button type="button" disabled={submitting} onClick={handleSubmit}>
        {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
      </Button>
    </div>
  );
}
