'use client';

import { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import type { ListingImageItem } from '@/lib/catalog-api';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

interface ListingGalleryProps {
  title: string;
  images: ListingImageItem[];
}

export function ListingGallery({ title, images }: ListingGalleryProps) {
  const safeImages =
    images.length > 0
      ? images
      : [
          {
            url: 'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg',
            position: 0,
            isDefect: false,
          },
        ];

  const [activeIdx, setActiveIdx] = useState(0);
  const current = safeImages[activeIdx] ?? safeImages[0];

  return (
    <div className="space-y-3">
      {/* Main 4:5 photo with zoom dialog */}
      <Dialog>
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label="Phóng to ảnh sản phẩm"
            className="group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-xl bg-secondary"
          >
            <img
              src={current.url}
              alt={`${title} - ảnh ${activeIdx + 1}`}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
            {current.isDefect && (
              <span className="absolute left-3 top-3 rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-destructive-foreground">
                Ảnh lỗi
              </span>
            )}
            <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-card/90 text-foreground backdrop-blur-sm">
              <ZoomIn className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
          <img
            src={current.url}
            alt={title}
            className="max-h-[85vh] w-full rounded-xl object-contain"
          />
        </DialogContent>
      </Dialog>

      {/* Thumbnails */}
      {safeImages.length > 1 && (
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {safeImages.map((img, idx) => (
            <button
              key={img.url + idx}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`relative aspect-square cursor-pointer overflow-hidden rounded-lg border-2 transition ${
                idx === activeIdx
                  ? 'border-primary'
                  : 'border-transparent opacity-75 hover:opacity-100'
              }`}
            >
              <img
                src={img.url}
                alt={`Thu nhỏ ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              {img.isDefect && (
                <span className="absolute bottom-0 left-0 right-0 bg-destructive/90 py-0.5 text-center text-[9px] font-semibold text-white">
                  Lỗi
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
