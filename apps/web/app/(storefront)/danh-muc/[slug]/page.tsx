import type { Metadata } from 'next';
import { Suspense } from 'react';
import { fetchBrands, fetchCategories, fetchListings } from '@/lib/catalog-api';
import { buildMetadata } from '@/lib/seo';
import { ListingCatalogView } from '@/components/search/ListingCatalogView';
import { Skeleton } from '@/components/ui/skeleton';

interface CategoryPageProps {
  params: { slug: string };
  searchParams: Record<string, string | string[] | undefined>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const categories = await fetchCategories();
  const flat = categories.flatMap((c) => [c, ...(c.children ?? [])]);
  const cat = flat.find((c) => c.slug === params.slug);
  const name = cat?.name ?? 'Danh mục';
  return buildMetadata({
    title: name,
    description: `Mua sắm ${name} cũ & tái chế tuyển chọn, kiểm hàng 72h với ReLoop Escrow.`,
    path: `/danh-muc/${params.slug}`,
  });
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const [listingsRes, categories, brands] = await Promise.all([
    fetchListings({ ...searchParams, category: params.slug }),
    fetchCategories(),
    fetchBrands(),
  ]);

  const flat = categories.flatMap((c) => [c, ...(c.children ?? [])]);
  const cat = flat.find((c) => c.slug === params.slug);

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
        title={cat?.name ?? params.slug}
        subtitle={
          cat
            ? `${listingsRes.meta.total} sản phẩm · Tiết kiệm ~${cat.co2PerItemKg} kg CO₂ / món`
            : `${listingsRes.meta.total} sản phẩm`
        }
        activeCategorySlug={params.slug}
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
