'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Heart } from 'lucide-react';
import { ConditionGrade } from '@/lib/format';
import { ConditionBadge } from './ConditionBadge';
import { PriceTag } from './PriceTag';

export interface ListingCardData {
  id: number | string;
  slug: string;
  title: string;
  price: number;
  originalPrice?: number | null;
  conditionGrade: ConditionGrade;
  size?: string | null;
  province: string;
  imageUrl: string;
  co2SavedKg?: number;
}

interface ListingCardProps {
  listing: ListingCardData;
}

export function ListingCard({ listing }: ListingCardProps) {
  const [liked, setLiked] = useState(false);

  return (
    <article className="group flex flex-col">
      {/* Photo-first frame */}
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-secondary">
        <Link href={`/san-pham/${listing.slug}`} className="block h-full w-full">
          <img
            src={listing.imageUrl}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        <div className="pointer-events-none absolute left-2 top-2">
          <ConditionBadge grade={listing.conditionGrade} subtle />
        </div>

        <button
          type="button"
          onClick={() => setLiked((v) => !v)}
          aria-pressed={liked}
          aria-label={liked ? 'Bỏ yêu thích' : 'Lưu sản phẩm'}
          className="absolute bottom-2 right-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-card/90 text-foreground backdrop-blur-sm transition hover:bg-card active:opacity-80"
        >
          <Heart
            className={`h-4 w-4 transition ${
              liked ? 'fill-destructive text-destructive' : 'text-foreground/80'
            }`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Crisp metadata below photo */}
      <Link href={`/san-pham/${listing.slug}`} className="mt-2.5 flex flex-col gap-1">
        <PriceTag price={listing.price} originalPrice={listing.originalPrice} />

        <h3 className="line-clamp-1 text-[13px] font-medium text-foreground transition group-hover:text-primary">
          {listing.title}
        </h3>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {listing.size && (
            <>
              <span className="font-medium text-foreground/80">Size {listing.size}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="truncate">{listing.province}</span>
        </div>
      </Link>
    </article>
  );
}
