import type { Metadata } from 'next';
import { Suspense } from 'react';
import { fetchBrands, fetchCategories, fetchListings } from '@/lib/catalog-api';
import { buildMetadata } from '@/lib/seo';
import { ListingCatalogView } from '@/components/search/ListingCatalogView';
import { Skeleton } from '@/components/ui/skeleton';

interface SearchPageProps {
  searchParams: Record<string, string | string[] | undefined>;
}

export function generateMetadata({ searchParams }: SearchPageProps): Metadata {
  const q = typeof searchParams.q === 'string' ? searchParams.q : '';
  return buildMetadata({
    title: q ? `Tìm kiếm: ${q}` : 'Khám phá sản phẩm',
    description: 'Tìm kiếm thời trang đồ cũ và tái chế có Escrow bảo vệ trên ReLoop.',
    path: '/tim-kiem',
  });
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const [listingsRes, categories, brands] = await Promise.all([
    fetchListings(searchParams),
    fetchCategories(),
    fetchBrands(),
  ]);

  const q = typeof searchParams.q === 'string' ? searchParams.q.trim() : '';

  return (
    <Suspense
      fallback={
        <div className="container grid grid-cols-2 gap-4 py-8 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-lg" />
          ))}
        </div>
      }
    >
      <ListingCatalogView
        title={q ? `Kết quả cho "${q}"` : 'Tất cả sản phẩm'}
        listings={listingsRes.data}
        total={listingsRes.meta.total}
        page={listingsRes.meta.page}
        totalPages={listingsRes.meta.totalPages}
        categories={categories}
        brands={brands}
        facets={listingsRes.facets}
      />
    </Suspense>
  );
}
