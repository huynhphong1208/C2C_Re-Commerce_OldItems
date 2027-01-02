import { notFound } from 'next/navigation';
import { BadgeCheck, MapPin, ShieldCheck, Star } from 'lucide-react';
import { fetchShopByUsername } from '@/lib/catalog-api';
import { ListingCard } from '@/components/listing/ListingCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface ShopPageProps {
  params: { username: string };
}

export default async function ShopPage({ params }: ShopPageProps) {
  const shop = await fetchShopByUsername(params.username);
  if (!shop) notFound();

  const { seller, listings, reviews } = shop;

  return (
    <div className="container space-y-6 py-6 md:py-8">
      {/* Shop Banner */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="h-24 bg-[#1F2933] sm:h-32" />
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div className="-mt-10 flex items-end gap-4 sm:-mt-12">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-secondary text-2xl font-bold text-primary sm:h-24 sm:w-24">
              {seller.avatarUrl ? (
                <img
                  src={seller.avatarUrl}
                  alt={seller.username}
                  className="h-full w-full object-cover"
                />
              ) : (
                (seller.fullName || seller.username)[0]?.toUpperCase()
              )}
            </div>
            <div className="pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-foreground sm:text-2xl">
                  {seller.fullName || seller.username}
                </h1>
                {seller.kycStatus === 'VERIFIED' && (
                  <BadgeCheck className="h-5 w-5 text-escrow" />
                )}
                {seller.isTrustedSeller && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Người bán tin cậy
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">@{seller.username}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm">
            <div>
              <p className="flex items-center gap-1 font-bold text-foreground tabular-price">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {(seller.avgRating ?? seller.reputationScore).toFixed(1)}
              </p>
              <p className="text-xs text-muted-foreground">
                {seller.reviewCount ?? 0} đánh giá
              </p>
            </div>
            <div>
              <p className="font-bold text-foreground tabular-price">
                {seller.completedOrders ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Đơn hoàn tất</p>
            </div>
            <div>
              <p className="font-bold text-foreground tabular-price">
                {seller.activeCount ?? listings.length}
              </p>
              <p className="text-xs text-muted-foreground">Đang bán</p>
            </div>
            {seller.province && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                {seller.province}
              </div>
            )}
          </div>
        </div>
        {seller.bio && (
          <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground sm:px-8">
            {seller.bio}
          </p>
        )}
      </section>

      {/* Tabs */}
      <Tabs defaultValue="listings" className="space-y-5">
        <TabsList>
          <TabsTrigger value="listings">Đang bán ({listings.length})</TabsTrigger>
          <TabsTrigger value="reviews">Đánh giá ({reviews.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="listings">
          {listings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center text-sm text-muted-foreground">
              Shop hiện chưa có sản phẩm nào đang bán.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4">
              {listings.map((item) => (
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
          )}
        </TabsContent>

        <TabsContent value="reviews">
          {reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center text-sm text-muted-foreground">
              Shop chưa có đánh giá nào.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {rev.author.fullName || rev.author.username}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-foreground tabular-price">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {rev.rating}/5
                    </span>
                  </div>
                  {rev.comment && (
                    <p className="mt-2 text-sm text-foreground/85">{rev.comment}</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
