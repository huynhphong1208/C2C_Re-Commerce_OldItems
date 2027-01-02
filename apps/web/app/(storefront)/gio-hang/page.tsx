'use client';

import {
  AlertTriangle,
  ArrowRight,
  ShoppingBag,
  Store,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CONDITION_GRADE_LABELS, ConditionGrade } from '@reloop/shared';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { EscrowBadge } from '@/components/order/EscrowBadge';
import { Button } from '@/components/ui/button';
import { api, ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

interface CartItemView {
  id: number;
  listingId: number;
  slug: string;
  title: string;
  imageUrl: string | null;
  size: string | null;
  conditionGrade: ConditionGrade;
  province: string;
  originalListingPrice: number;
  effectivePrice: number;
  offerId: number | null;
  available: boolean;
  unavailableReason: string | null;
}

interface CartGroup {
  seller: {
    id: number;
    username: string;
    fullName: string;
  };
  items: CartItemView[];
  subtotal: number;
}

interface CartData {
  groups: CartGroup[];
  totalCount: number;
  availableCount: number;
  subtotal: number;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function CartContent() {
  const router = useRouter();
  const [cart, setCart] = useState<CartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<number | null>(null);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<CartData>('/cart');
      setCart(data);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        toast.error(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  const handleRemove = async (listingId: number) => {
    setRemovingId(listingId);
    try {
      const next = await api.delete<CartData>(`/cart/${listingId}`);
      setCart(next);
      track(TRACK_EVENTS.REMOVE_FROM_CART, { listingId });
      toast.success('Đã xóa sản phẩm khỏi giỏ hàng');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không thể xóa sản phẩm');
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="container py-10">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-secondary" />
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="h-56 animate-pulse rounded-xl bg-secondary lg:col-span-2" />
          <div className="h-48 animate-pulse rounded-xl bg-secondary" />
        </div>
      </div>
    );
  }

  if (!cart || cart.groups.length === 0) {
    return (
      <div className="container py-16">
        <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-card">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-foreground">
            Giỏ hàng của bạn đang trống
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Khám phá hàng trăm món đồ cũ chọn lọc được bảo vệ bởi ký quỹ Escrow.
          </p>
          <Button asChild className="mt-6 min-h-[44px] rounded-xl bg-primary px-6 text-primary-foreground hover:bg-primary-hover">
            <Link href="/tim-kiem">Khám phá sản phẩm</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 pb-24 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Giỏ hàng ({cart.totalCount})
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sản phẩm từ nhiều người bán sẽ được tự động tách thành từng đơn con có
            hồ sơ Escrow riêng khi thanh toán.
          </p>
        </div>
        <EscrowBadge variant="compact" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {cart.groups.map((group) => (
            <section
              key={group.seller.id}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
            >
              <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-3">
                <Link
                  href={`/shop/${group.seller.username}`}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary"
                >
                  <Store className="h-4 w-4 text-primary" aria-hidden="true" />
                  {group.seller.fullName}
                </Link>
                <span className="text-xs text-muted-foreground tabular-price">
                  Tạm tính shop: {formatVnd(group.subtotal)}
                </span>
              </div>

              <div className="divide-y divide-border">
                {group.items.map((item) => {
                  const grade = CONDITION_GRADE_LABELS[item.conditionGrade];
                  return (
                    <div
                      key={item.id}
                      className={`flex gap-4 p-4 ${item.available ? '' : 'bg-red-50/40'}`}
                    >
                      <Link
                        href={`/san-pham/${item.slug}`}
                        className="h-24 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary"
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className={`h-full w-full object-cover ${item.available ? '' : 'grayscale opacity-70'}`}
                          />
                        ) : null}
                      </Link>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/san-pham/${item.slug}`}
                              className="line-clamp-2 text-sm font-semibold text-foreground hover:text-primary"
                            >
                              {item.title}
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleRemove(item.listingId)}
                              disabled={removingId === item.listingId}
                              aria-label={`Xóa ${item.title} khỏi giỏ hàng`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {grade && (
                              <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${grade.badgeClass}`}>
                                {grade.label}
                              </span>
                            )}
                            {item.size && <span>Size {item.size}</span>}
                            <span>· {item.province}</span>
                          </div>

                          {!item.available && (
                            <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-destructive">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {item.unavailableReason || 'Đã có người mua'}
                            </p>
                          )}
                        </div>

                        <div className="mt-2 flex items-baseline gap-2 tabular-price">
                          <span className="text-base font-bold text-foreground">
                            {formatVnd(item.effectivePrice)}
                          </span>
                          {item.offerId && item.effectivePrice < item.originalListingPrice && (
                            <>
                              <span className="text-xs text-muted-foreground line-through">
                                {formatVnd(item.originalListingPrice)}
                              </span>
                              <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                Giá trả giá
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-base font-semibold text-foreground">
              Tóm tắt giỏ hàng
            </h2>
            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Sản phẩm khả dụng</span>
                <span className="font-medium tabular-price">{cart.availableCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tạm tính tiền hàng</span>
                <span className="font-bold text-foreground tabular-price">
                  {formatVnd(cart.subtotal)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Phí vận chuyển, phí bảo vệ người mua (2%) và mã giảm giá sẽ được
                tính ở bước thanh toán.
              </p>
            </div>

            <Button
              type="button"
              disabled={cart.availableCount === 0}
              onClick={() => {
                track(TRACK_EVENTS.BEGIN_CHECKOUT, { value: cart.subtotal });
                router.push('/thanh-toan');
              }}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Tiến hành thanh toán
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <EscrowBadge variant="card" />
        </aside>
      </div>
    </div>
  );
}

export default function CartPage() {
  return (
    <RequireAuth>
      <CartContent />
    </RequireAuth>
  );
}

