'use client';

import { useEffect, useState } from 'react';
import type { ListingDetail } from '@/lib/catalog-api';
import { ListingCard } from '@/components/listing/ListingCard';

interface SimilarListingsProps {
  listingId: number;
}

const FALLBACK_IMG =
  'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg';

export function SimilarListings({ listingId }: SimilarListingsProps) {
  const [similar, setSimilar] = useState<ListingDetail[]>([]);
  const [alsoViewed, setAlsoViewed] = useState<ListingDetail[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/v1/listings/${listingId}/similar?limit=4`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        if (active && Array.isArray(j.data)) setSimilar(j.data);
      })
      .catch(() => {});

    fetch(`/api/v1/listings/${listingId}/also-viewed?limit=4`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        if (active && Array.isArray(j.data)) setAlsoViewed(j.data);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [listingId]);

  const mapItem = (item: ListingDetail) => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    price: item.price,
    originalPrice: item.originalPrice,
    conditionGrade: item.conditionGrade,
    size: item.size,
    province: item.province,
    imageUrl: item.images?.[0]?.url ?? FALLBACK_IMG,
  });

  return (
    <div className="space-y-10">
      {similar.length > 0 && (
        <section className="space-y-4 border-t border-border pt-8">
          <h2 className="text-lg font-semibold text-foreground">
            Sản phẩm tương tự
          </h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 md:gap-x-5">
            {similar.map((item) => (
              <ListingCard key={item.id} listing={mapItem(item)} />
            ))}
          </div>
        </section>
      )}

      {alsoViewed.length > 0 && (
        <section className="space-y-4 border-t border-border pt-8">
          <h2 className="text-lg font-semibold text-foreground">
            Người xem cũng xem
          </h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 md:gap-x-5">
            {alsoViewed.map((item) => (
              <ListingCard key={item.id} listing={mapItem(item)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
