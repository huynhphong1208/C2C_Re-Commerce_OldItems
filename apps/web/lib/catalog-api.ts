import type { ConditionGrade } from '@/lib/format';

export interface CategoryNode {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  icon: string | null;
  co2PerItemKg: number;
  waterPerItemL: number;
  children?: CategoryNode[];
}

export interface BrandItem {
  id: number;
  name: string;
  slug: string;
}

export interface ListingImageItem {
  id?: number;
  url: string;
  position: number;
  isDefect: boolean;
}

export interface SellerSummary {
  id: number;
  username: string;
  fullName?: string;
  avatarUrl: string | null;
  bio?: string | null;
  province?: string | null;
  kycStatus: string;
  reputationScore: number;
  createdAt?: string;
  completedOrders?: number;
  onTimeRate?: number;
  activeCount?: number;
  reviewCount?: number;
  avgRating?: number;
  isTrustedSeller?: boolean;
}

export interface ListingDetail {
  id: number;
  sellerId: number;
  slug: string;
  title: string;
  description: string;
  size: string | null;
  color: string | null;
  material: string | null;
  measurements: Record<string, unknown> | null;
  conditionGrade: ConditionGrade;
  defectNote: string | null;
  price: number;
  originalPrice: number | null;
  quantity: number;
  weightG: number;
  lat: number;
  lng: number;
  province: string;
  district: string | null;
  status: string;
  rejectReason: string | null;
  viewCount: number;
  co2SavedKg: number;
  createdAt: string;
  images: ListingImageItem[];
  category: CategoryNode & { parent?: { id: number; name: string; slug: string } | null };
  brand: BrandItem | null;
  seller?: SellerSummary;
  sameShopListings?: ListingDetail[];
}

export interface FacetsData {
  conditions: Array<{ value: ConditionGrade; count: number }>;
  sizes: Array<{ value: string; count: number }>;
  brands: Array<{ slug: string; name: string; count: number }>;
}

export interface ListingsResponse {
  data: ListingDetail[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  facets?: FacetsData;
}

export interface ReviewItem {
  id: number;
  rating: number;
  comment: string | null;
  images: string[] | null;
  createdAt: string;
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface ShopResponse {
  data: {
    seller: SellerSummary;
    listings: ListingDetail[];
    reviews: ReviewItem[];
  };
}

function getApiBase(): string {
  if (typeof window === 'undefined') {
    return (process.env.API_URL || 'http://localhost:4000') + '/api/v1';
  }
  return '/api/v1';
}

export async function fetchCategories(): Promise<CategoryNode[]> {
  try {
    const res = await fetch(`${getApiBase()}/categories`, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

export async function fetchBrands(): Promise<BrandItem[]> {
  try {
    const res = await fetch(`${getApiBase()}/brands`, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

export async function fetchListings(
  params: Record<string, string | string[] | undefined>,
): Promise<ListingsResponse> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (!v) continue;
    if (Array.isArray(v)) {
      v.filter(Boolean).forEach((item) => qs.append(k, item));
    } else {
      qs.set(k, v);
    }
  }
  try {
    const res = await fetch(`${getApiBase()}/listings?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      return { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } };
    }
    const json = await res.json();
    return {
      data: Array.isArray(json.data) ? json.data : [],
      meta: json.meta ?? { page: 1, pageSize: 20, total: 0, totalPages: 1 },
      facets: json.facets,
    };
  } catch {
    return { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } };
  }
}

export async function fetchListingBySlug(slug: string): Promise<ListingDetail | null> {
  try {
    const res = await fetch(
      `${getApiBase()}/listings/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return json.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchShopByUsername(username: string): Promise<ShopResponse['data'] | null> {
  try {
    const res = await fetch(
      `${getApiBase()}/shops/${encodeURIComponent(username)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return json.data ?? null;
  } catch {
    return null;
  }
}
