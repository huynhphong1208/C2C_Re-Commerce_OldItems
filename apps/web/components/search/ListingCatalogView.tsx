'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { PROVINCES } from '@reloop/shared';
import { CONDITION_META, ConditionGrade, formatVnd } from '@/lib/format';
import { track } from '@/lib/tracking';
import type { BrandItem, CategoryNode, FacetsData, ListingDetail } from '@/lib/catalog-api';
import { ListingCard } from '@/components/listing/ListingCard';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';

const SIZE_CHIPS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '29', '30', '31', '32', '38', '39', '40', '41', '42', 'Free'];
const CONDITION_ORDER: ConditionGrade[] = ['NEW_TAG', 'LIKE_NEW', 'GOOD', 'FAIR', 'UPCYCLED'];

interface ListingCatalogViewProps {
  title: string;
  subtitle?: string;
  activeCategorySlug?: string;
  listings: ListingDetail[];
  total: number;
  page: number;
  totalPages: number;
  categories: CategoryNode[];
  brands: BrandItem[];
  facets?: FacetsData;
}

export function ListingCatalogView({
  title,
  subtitle,
  activeCategorySlug,
  listings,
  total,
  page,
  totalPages,
  categories,
  brands,
  facets,
}: ListingCatalogViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [brandSearch, setBrandSearch] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const q = searchParams.get('q') ?? '';
  const sort = searchParams.get('sort') ?? 'newest';
  const province = searchParams.get('province') ?? '';
  const verifiedSeller = searchParams.get('verifiedSeller') === 'true';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';

  const selectedBrands = useMemo(
    () => searchParams.getAll('brand').flatMap((v) => v.split(',')).filter(Boolean),
    [searchParams],
  );
  const selectedSizes = useMemo(
    () => searchParams.getAll('size').flatMap((v) => v.split(',')).filter(Boolean),
    [searchParams],
  );
  const selectedConditions = useMemo(
    () => searchParams.getAll('condition').flatMap((v) => v.split(',')).filter(Boolean),
    [searchParams],
  );

  const [minDraft, setMinDraft] = useState(minPrice);
  const [maxDraft, setMaxDraft] = useState(maxPrice);

  useEffect(() => {
    setMinDraft(minPrice);
    setMaxDraft(maxPrice);
  }, [minPrice, maxPrice]);

  useEffect(() => {
    if (q) {
      track('search', { query: q, total });
    }
  }, [q, total]);

  const updateParams = (mutate: (p: URLSearchParams) => void, filterName?: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('page');
    mutate(next);
    if (filterName) {
      track('filter_apply', { filter: filterName });
    }
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const toggleMulti = (key: string, value: string) => {
    updateParams((p) => {
      const current = p.getAll(key).flatMap((v) => v.split(',')).filter(Boolean);
      const exists = current.includes(value);
      const updated = exists ? current.filter((v) => v !== value) : [...current, value];
      p.delete(key);
      updated.forEach((v) => p.append(key, v));
    }, `${key}:${value}`);
  };

  const clearAll = () => {
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    router.push(next.toString() ? `${pathname}?${next.toString()}` : pathname);
  };

  const applyPrice = () => {
    updateParams((p) => {
      if (minDraft.trim()) p.set('minPrice', minDraft.trim());
      else p.delete('minPrice');
      if (maxDraft.trim()) p.set('maxPrice', maxDraft.trim());
      else p.delete('maxPrice');
    }, 'price');
  };

  const facetCount = {
    condition: new Map((facets?.conditions ?? []).map((f) => [f.value, f.count])),
    size: new Map((facets?.sizes ?? []).map((f) => [f.value, f.count])),
    brand: new Map((facets?.brands ?? []).map((f) => [f.slug, f.count])),
  };

  const filteredBrands = useMemo(() => {
    const kw = brandSearch.trim().toLowerCase();
    const list = kw
      ? brands.filter((b) => b.name.toLowerCase().includes(kw))
      : brands.slice(0, 12);
    return list;
  }, [brands, brandSearch]);

  const activeChips = useMemo(() => {
    const chips: Array<{ label: string; onRemove: () => void }> = [];
    if (q) {
      chips.push({
        label: `"${q}"`,
        onRemove: () => updateParams((p) => p.delete('q')),
      });
    }
    selectedConditions.forEach((c) => {
      const label = CONDITION_META[c as ConditionGrade]?.label ?? c;
      chips.push({ label, onRemove: () => toggleMulti('condition', c) });
    });
    selectedSizes.forEach((s) => {
      chips.push({ label: `Size ${s}`, onRemove: () => toggleMulti('size', s) });
    });
    selectedBrands.forEach((slug) => {
      const found = brands.find((b) => b.slug === slug)?.name ?? slug;
      chips.push({ label: found, onRemove: () => toggleMulti('brand', slug) });
    });
    if (minPrice || maxPrice) {
      const text = `${minPrice ? formatVnd(Number(minPrice)) : '0₫'} – ${
        maxPrice ? formatVnd(Number(maxPrice)) : 'Không giới hạn'
      }`;
      chips.push({
        label: text,
        onRemove: () =>
          updateParams((p) => {
            p.delete('minPrice');
            p.delete('maxPrice');
          }),
      });
    }
    if (province) {
      chips.push({
        label: province,
        onRemove: () => updateParams((p) => p.delete('province')),
      });
    }
    if (verifiedSeller) {
      chips.push({
        label: 'Người bán đã eKYC',
        onRemove: () => updateParams((p) => p.delete('verifiedSeller')),
      });
    }
    return chips;
  }, [
    q,
    selectedConditions,
    selectedSizes,
    selectedBrands,
    minPrice,
    maxPrice,
    province,
    verifiedSeller,
    brands,
  ]);

  const FilterPanel = (
    <div className="space-y-6">
      {/* Categories */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Danh mục
        </h3>
        <div className="space-y-1">
          <Link
            href="/tim-kiem"
            className={`block rounded-md px-2 py-1.5 text-sm transition ${
              !activeCategorySlug
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            Tất cả danh mục
          </Link>
          {categories.map((cat) => (
            <div key={cat.id} className="space-y-0.5">
              <Link
                href={`/danh-muc/${cat.slug}`}
                className={`block rounded-md px-2 py-1.5 text-sm transition ${
                  activeCategorySlug === cat.slug
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-foreground/90 hover:bg-secondary'
                }`}
              >
                {cat.name}
              </Link>
              {cat.children && cat.children.length > 0 && activeCategorySlug && (
                cat.slug === activeCategorySlug ||
                cat.children.some((c) => c.slug === activeCategorySlug)
              ) && (
                <div className="ml-3 space-y-0.5 border-l border-border pl-2">
                  {cat.children.map((sub) => (
                    <Link
                      key={sub.id}
                      href={`/danh-muc/${sub.slug}`}
                      className={`block rounded-md px-2 py-1 text-xs transition ${
                        activeCategorySlug === sub.slug
                          ? 'font-semibold text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Price range */}
      <div className="space-y-2.5 border-t border-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Khoảng giá (₫)
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            step={10000}
            placeholder="Từ"
            value={minDraft}
            onChange={(e) => setMinDraft(e.target.value)}
            className="h-9 bg-background text-xs tabular-price"
          />
          <Input
            type="number"
            min={0}
            step={10000}
            placeholder="Đến"
            value={maxDraft}
            onChange={(e) => setMaxDraft(e.target.value)}
            className="h-9 bg-background text-xs tabular-price"
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={applyPrice} className="w-full">
          Áp dụng giá
        </Button>
      </div>

      {/* Condition */}
      <div className="space-y-2.5 border-t border-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Tình trạng
        </h3>
        <div className="space-y-2">
          {CONDITION_ORDER.map((grade) => {
            const count = facetCount.condition.get(grade);
            const checked = selectedConditions.includes(grade);
            return (
              <label
                key={grade}
                className="flex cursor-pointer items-center justify-between gap-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleMulti('condition', grade)}
                  />
                  <span>{CONDITION_META[grade].label}</span>
                </span>
                {count !== undefined && (
                  <span className="text-xs text-muted-foreground tabular-price">
                    {count}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* Size chips */}
      <div className="space-y-2.5 border-t border-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Size
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {SIZE_CHIPS.map((s) => {
            const active = selectedSizes.includes(s);
            const count = facetCount.size.get(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleMulti('size', s)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:border-primary'
                }`}
              >
                <span>{s}</span>
                {count !== undefined && (
                  <span className={active ? 'text-white/80' : 'text-muted-foreground'}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div className="space-y-2.5 border-t border-border pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Thương hiệu
          </h3>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={brandSearch}
              onChange={(e) => setBrandSearch(e.target.value)}
              placeholder="Tìm thương hiệu..."
              className="h-8 bg-background pl-8 text-xs"
            />
          </div>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {filteredBrands.map((brand) => {
              const count = facetCount.brand.get(brand.slug);
              return (
                <label
                  key={brand.id}
                  className="flex cursor-pointer items-center justify-between gap-2 text-sm"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Checkbox
                      checked={selectedBrands.includes(brand.slug)}
                      onCheckedChange={() => toggleMulti('brand', brand.slug)}
                    />
                    <span className="truncate">{brand.name}</span>
                  </span>
                  {count !== undefined && (
                    <span className="text-xs text-muted-foreground tabular-price">
                      {count}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Province */}
      <div className="space-y-2.5 border-t border-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Khu vực
        </h3>
        <Select
          value={province || '__ALL__'}
          onValueChange={(val) =>
            updateParams((p) => {
              if (val === '__ALL__') p.delete('province');
              else p.set('province', val);
            }, 'province')
          }
        >
          <SelectTrigger className="h-9 bg-background text-sm">
            <SelectValue placeholder="Toàn quốc" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__ALL__">Toàn quốc</SelectItem>
            {PROVINCES.map((prov) => (
              <SelectItem key={prov.name} value={prov.name}>
                {prov.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Verified seller toggle */}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
        <Label htmlFor="verified-seller-toggle" className="cursor-pointer text-sm">
          Chỉ người bán đã eKYC
        </Label>
        <Switch
          id="verified-seller-toggle"
          checked={verifiedSeller}
          onCheckedChange={(checked) =>
            updateParams((p) => {
              if (checked) p.set('verifiedSeller', 'true');
              else p.delete('verifiedSeller');
            }, 'verifiedSeller')
          }
        />
      </div>
    </div>
  );

  const goPage = (target: number) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('page', String(target));
    router.push(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="container py-6 md:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {subtitle ?? `${total} sản phẩm đang bán`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile filter trigger */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="md:hidden">
                <SlidersHorizontal className="mr-1.5 h-4 w-4" />
                Bộ lọc
                {activeChips.length > 0 && ` (${activeChips.length})`}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
              <SheetHeader className="mb-4">
                <SheetTitle>Bộ lọc sản phẩm</SheetTitle>
              </SheetHeader>
              {FilterPanel}
              <div className="mt-6 flex gap-2">
                <Button variant="outline" onClick={clearAll} className="flex-1">
                  Xóa tất cả
                </Button>
                <Button onClick={() => setMobileOpen(false)} className="flex-1">
                  Xem {total} kết quả
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          {/* Sort */}
          <Select
            value={sort}
            onValueChange={(val) =>
              updateParams((p) => p.set('sort', val), `sort:${val}`)
            }
          >
            <SelectTrigger className="h-9 w-[170px] bg-card text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Mới nhất</SelectItem>
              <SelectItem value="price_asc">Giá tăng dần</SelectItem>
              <SelectItem value="price_desc">Giá giảm dần</SelectItem>
              <SelectItem value="popular">Xem nhiều nhất</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition hover:border-primary"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            Xóa tất cả
          </button>
        </div>
      )}

      <div className="flex gap-8">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 md:block">{FilterPanel}</aside>

        {/* Results grid */}
        <div className="min-w-0 flex-1">
          {listings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <h2 className="text-base font-semibold text-foreground">
                Chưa tìm thấy sản phẩm phù hợp
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Thử nới lỏng bộ lọc giá, size hoặc xóa bớt tiêu chí tìm kiếm.
              </p>
              {activeChips.length > 0 && (
                <Button variant="outline" onClick={clearAll} className="mt-4">
                  Xóa bộ lọc
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:gap-x-5 md:gap-y-8 lg:grid-cols-4">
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

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => goPage(page - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Trước
                  </Button>
                  <span className="px-3 text-sm text-muted-foreground tabular-price">
                    Trang {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => goPage(page + 1)}
                  >
                    Sau
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
