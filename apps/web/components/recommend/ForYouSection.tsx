'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { ListingDetail } from '@/lib/catalog-api';
import { ListingCard } from '@/components/listing/ListingCard';

const FALLBACK_IMG =
  'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg';

export function ForYouSection() {
  const [items, setItems] = useState<ListingDetail[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/recommend/for-you?limit=4', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        if (active && Array.isArray(j.data)) setItems(j.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="container space-y-5">
      <div className="flex items-end justify-between border-b border-border pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground md:text-2xl">
            <Sparkles className="h-5 w-5 text-primary" />
            Gợi ý cho bạn
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Cá nhân hóa dựa trên lịch sử xem và sản phẩm nổi bật
          </p>
        </div>
        <Link
          href="/tim-kiem?sort=popular"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Xem thêm
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4">
        {items.map((item) => (
          <ListingCard
            key={item.id}
            listing={{
              id: item.id,
              slug: item.slug,
              title: item.title,
              price: item.price,
              originalPrice: item.originalPrice,
              conditionGrade: item.conditionGrade,
              size: item.size,
              province: item.province,
              imageUrl: item.images?.[0]?.url ?? FALLBACK_IMG,
            }}
          />
        ))}
      </div>
    </section>
  );
}
