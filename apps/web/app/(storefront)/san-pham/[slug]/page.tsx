import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BadgeCheck,
  ChevronRight,
  Droplets,
  Leaf,
  MapPin,
  Star,
} from 'lucide-react';
import { fetchListingBySlug } from '@/lib/catalog-api';
import { CONDITION_META } from '@/lib/format';
import { breadcrumbJsonLd, buildMetadata, productJsonLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import { EscrowBadge } from '@/components/order/EscrowBadge';
import { ConditionBadge } from '@/components/listing/ConditionBadge';
import { PriceTag } from '@/components/listing/PriceTag';
import { ListingGallery } from '@/components/listing/ListingGallery';
import { ListingCard } from '@/components/listing/ListingCard';
import { ProductActions } from '@/components/listing/ProductActions';
import { SimilarListings } from '@/components/recommend/SimilarListings';

interface PdpProps {
  params: { slug: string };
}

export async function generateMetadata({ params }: PdpProps): Promise<Metadata> {
  const listing = await fetchListingBySlug(params.slug);
  if (!listing) {
    return buildMetadata({
      title: 'Không tìm thấy sản phẩm',
      description: 'Sản phẩm không tồn tại hoặc đã bị ẩn trên ReLoop.',
      path: `/san-pham/${params.slug}`,
    });
  }
  return buildMetadata({
    title: listing.title,
    description: listing.description.slice(0, 155),
    path: `/san-pham/${listing.slug}`,
    image: listing.images?.[0]?.url,
  });
}

export default async function ProductDetailPage({ params }: PdpProps) {
  const listing = await fetchListingBySlug(params.slug);
  if (!listing) notFound();

  const condMeta = CONDITION_META[listing.conditionGrade];
  const measurementEntries = Object.entries(listing.measurements ?? {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== '',
  );

  const breadcrumbs = [
    { name: 'Trang chủ', url: '/' },
    ...(listing.category.parent
      ? [{ name: listing.category.parent.name, url: `/danh-muc/${listing.category.parent.slug}` }]
      : []),
    { name: listing.category.name, url: `/danh-muc/${listing.category.slug}` },
    { name: listing.title, url: `/san-pham/${listing.slug}` },
  ];

  return (
    <div className="container space-y-12 py-6 pb-24 md:py-8 md:pb-8">
      <JsonLd data={productJsonLd(listing as unknown as Record<string, unknown>)} />
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        {breadcrumbs.map((bc, idx) => (
          <span key={bc.url} className="inline-flex items-center gap-1">
            {idx > 0 && <ChevronRight className="h-3 w-3" />}
            {idx === breadcrumbs.length - 1 ? (
              <span className="line-clamp-1 font-medium text-foreground">{bc.name}</span>
            ) : (
              <Link href={bc.url} className="transition hover:text-primary">
                {bc.name}
              </Link>
            )}
          </span>
        ))}
      </nav>

      {/* Main 2-column PDP */}
      <div className="grid gap-8 md:grid-cols-12 md:gap-10">
        {/* Left gallery */}
        <div className="md:col-span-6 lg:col-span-7">
          <ListingGallery title={listing.title} images={listing.images} />
        </div>

        {/* Right info */}
        <div className="space-y-6 md:col-span-6 lg:col-span-5">
          <div className="space-y-3 border-b border-border pb-5">
            <div className="flex flex-wrap items-center gap-2">
              <ConditionBadge grade={listing.conditionGrade} />
              {listing.brand && (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                  {listing.brand.name}
                </span>
              )}
              {listing.status !== 'ACTIVE' && (
                <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive">
                  {listing.status}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold leading-snug tracking-tight text-foreground">
              {listing.title}
            </h1>

            <PriceTag
              price={listing.price}
              originalPrice={listing.originalPrice}
              size="lg"
            />

            <p className="text-xs text-muted-foreground">{condMeta.description}</p>
          </div>

          {/* Actions */}
          <ProductActions
            listingId={listing.id}
            price={listing.price}
            status={listing.status}
          />

          {/* Escrow badge chính thức từ TV1 */}
          <EscrowBadge variant="card" />

          {/* Quick specs */}
          <div className="space-y-2.5 border-b border-border pb-5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Size</span>
              <span className="font-medium text-foreground">{listing.size || 'Chưa rõ'}</span>
            </div>
            {listing.color && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Màu sắc</span>
                <span className="font-medium text-foreground">{listing.color}</span>
              </div>
            )}
            {listing.material && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Chất liệu</span>
                <span className="font-medium text-foreground">{listing.material}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Khu vực</span>
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                {listing.district ? `${listing.district}, ` : ''}
                {listing.province}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Khối lượng</span>
              <span className="font-medium text-foreground tabular-price">{listing.weightG} g</span>
            </div>
          </div>

          {/* Environmental impact */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-accent/60 p-3.5">
            <div className="flex items-center gap-2.5">
              <Leaf className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
              <div>
                <p className="text-xs font-semibold text-foreground tabular-price">
                  {listing.co2SavedKg.toFixed(1)} kg CO₂
                </p>
                <p className="text-[11px] text-muted-foreground">Ước tính tiết kiệm</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Droplets className="h-5 w-5 shrink-0 text-escrow" strokeWidth={1.75} />
              <div>
                <p className="text-xs font-semibold text-foreground tabular-price">
                  {(listing.category.waterPerItemL ?? 0).toLocaleString('vi-VN')} L
                </p>
                <p className="text-[11px] text-muted-foreground">Nước tiết kiệm</p>
              </div>
            </div>
          </div>

          {/* Seller card */}
          {listing.seller && (
            <Link
              href={`/shop/${listing.seller.username}`}
              className="flex items-center gap-3.5 rounded-xl border border-border bg-card p-3.5 transition hover:border-primary"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-semibold text-primary">
                {listing.seller.avatarUrl ? (
                  <img
                    src={listing.seller.avatarUrl}
                    alt={listing.seller.username}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (listing.seller.fullName || listing.seller.username)[0]?.toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {listing.seller.fullName || listing.seller.username}
                  </p>
                  {listing.seller.kycStatus === 'VERIFIED' && (
                    <BadgeCheck className="h-4 w-4 shrink-0 text-escrow" aria-label="Đã eKYC" />
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-0.5 font-medium text-foreground tabular-price">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {listing.seller.reputationScore.toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>{listing.seller.completedOrders ?? 0} đơn hoàn tất</span>
                </div>
              </div>
              <span className="text-xs font-medium text-primary">Xem shop →</span>
            </Link>
          )}
        </div>
      </div>

      {/* Description & Measurements */}
      <div className="grid gap-8 border-t border-border pt-8 md:grid-cols-12">
        <div className="space-y-4 md:col-span-7">
          <h2 className="text-lg font-semibold text-foreground">Mô tả chi tiết</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {listing.description}
          </p>
          {listing.defectNote && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
                Ghi chú tình trạng lỗi
              </p>
              <p className="mt-1 text-sm text-foreground">{listing.defectNote}</p>
            </div>
          )}
        </div>

        {measurementEntries.length > 0 && (
          <div className="space-y-4 md:col-span-5">
            <h2 className="text-lg font-semibold text-foreground">Bảng số đo (cm)</h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-sm">
                <tbody>
                  {measurementEntries.map(([key, val]) => (
                    <tr key={key} className="border-b border-border last:border-b-0">
                      <td className="px-4 py-2.5 capitalize text-muted-foreground">{key}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-foreground tabular-price">
                        {String(val)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Same shop listings */}
      {listing.sameShopListings && listing.sameShopListings.length > 0 && (
        <section className="space-y-4 border-t border-border pt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">
              Sản phẩm khác cùng shop
            </h2>
            {listing.seller && (
              <Link
                href={`/shop/${listing.seller.username}`}
                className="text-sm font-medium text-primary hover:underline"
              >
                Xem tất cả
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 md:gap-x-5">
            {listing.sameShopListings.map((item) => (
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
                  imageUrl:
                    item.images?.[0]?.url ??
                    'https://res.cloudinary.com/bu2csfnm/image/upload/f_auto,q_auto,w_800/v1798546358/reloop/catalog/ao-khoac-jean/01.jpg',
                }}
              />
            ))}
          </div>
        </section>
      )}
      {/* AI: Sản phẩm tương tự & Người xem cũng xem */}
      <SimilarListings listingId={listing.id} />
    </div>
  );
}
