'use client';

import {
  CreditCard,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BR, PROVINCES } from '@reloop/shared';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { VoucherInput } from '@/components/marketing/VoucherInput';
import { EscrowBadge } from '@/components/order/EscrowBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { api, ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

interface Address {
  id: number;
  receiverName: string;
  phone: string;
  province: string;
  ward: string | null;
  street: string;
  isDefault: boolean;
}

interface QuoteOrder {
  seller: { id: number; username: string; fullName: string };
  items: Array<{ listingId: number; title: string; imageUrl: string | null; price: number }>;
  subtotal: number;
  shippingFee: number;
  shippingDistanceKm: number;
  protectionFee: number;
  discount: number;
  total: number;
}

interface CheckoutQuote {
  orders: QuoteOrder[];
  summary: {
    subtotal: number;
    shippingFee: number;
    protectionFee: number;
    discount: number;
    grandTotal: number;
  };
  voucher: {
    code: string;
    valid: boolean;
    discount: number;
    reason?: string;
  } | null;
}

type Provider = 'VNPAY' | 'PAYOS' | 'WALLET';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function CheckoutContent() {
  const router = useRouter();
  const { user } = useAuth();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [showAddAddress, setShowAddAddress] = useState(false);

  const [receiverName, setReceiverName] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('TP. Hồ Chí Minh');
  const [street, setStreet] = useState('');

  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [voucherCode, setVoucherCode] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider>('VNPAY');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchQuote = useCallback(
    async (addressId: number, vCode?: string | null) => {
      try {
        const res = await api.post<CheckoutQuote>('/checkout/quote', {
          addressId,
          ...(vCode ? { voucherCode: vCode } : {}),
        });
        setQuote(res);
        return res;
      } catch (err) {
        if (err instanceof ApiRequestError) {
          toast.error(err.message);
          if (err.code === 'CART_EMPTY') {
            router.replace('/gio-hang');
          }
        }
        return null;
      }
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await api.get<Address[]>('/users/addresses');
        if (!active) return;
        setAddresses(list);
        if (list.length > 0) {
          const def = list.find((a) => a.isDefault) || list[0];
          setSelectedAddressId(def.id);
          await fetchQuote(def.id, null);
        } else {
          setShowAddAddress(true);
        }
      } catch (err) {
        if (err instanceof ApiRequestError) toast.error(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchQuote]);

  const handleCreateAddress = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.post<Address>('/users/addresses', {
        receiverName,
        phone,
        province,
        street,
        isDefault: true,
      });
      setAddresses((prev) => [created, ...prev]);
      setSelectedAddressId(created.id);
      setShowAddAddress(false);
      setReceiverName('');
      setPhone('');
      setStreet('');
      await fetchQuote(created.id, voucherCode);
      toast.success('Đã thêm địa chỉ giao hàng');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không thể lưu địa chỉ');
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Vui lòng chọn hoặc thêm địa chỉ giao hàng');
      return;
    }
    if (!acceptedTerms) {
      toast.error('Vui lòng đồng ý điều khoản bảo vệ ký quỹ Escrow');
      return;
    }

    setSubmitting(true);
    try {
      track(TRACK_EVENTS.ADD_PAYMENT_INFO, {
        provider,
        value: quote?.summary.grandTotal ?? 0,
      });

      const res = await api.post<{
        paymentCode: string;
        paid: boolean;
        paymentUrl?: string;
        checkoutUrl?: string;
      }>('/checkout', {
        addressId: selectedAddressId,
        voucherCode: voucherCode || undefined,
        provider,
        acceptedEscrowTerms: true,
      });

      if (res.paid) {
        track(TRACK_EVENTS.PURCHASE, {
          value: quote?.summary.grandTotal ?? 0,
          provider,
        });
        router.push(`/thanh-toan/ket-qua?code=${encodeURIComponent(res.paymentCode)}&provider=WALLET`);
        return;
      }

      const targetUrl = res.paymentUrl || res.checkoutUrl;
      if (targetUrl) {
        window.location.href = targetUrl;
        return;
      }

      router.push(`/thanh-toan/ket-qua?code=${encodeURIComponent(res.paymentCode)}`);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Thanh toán thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container py-10">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-secondary" />
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="h-96 animate-pulse rounded-xl bg-secondary lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl bg-secondary" />
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 pb-24 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Thanh toán ký quỹ Escrow
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Khi bấm đặt hàng, sản phẩm sẽ được khóa giữ chỗ trong{' '}
            <strong className="text-foreground">{BR.RESERVE_MINUTES} phút</strong> để
            chống bán trùng.
          </p>
        </div>
        <Link href="/gio-hang" className="text-sm font-medium text-primary hover:underline">
          ← Quay lại giỏ hàng
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* 1. Địa chỉ */}
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                1. Địa chỉ nhận hàng
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAddAddress((v) => !v)}
                className="min-h-[36px] rounded-lg"
              >
                <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                Thêm địa chỉ
              </Button>
            </div>

            {addresses.length > 0 && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setSelectedAddressId(addr.id);
                        void fetchQuote(addr.id, voucherCode);
                      }}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-primary bg-accent/50'
                          : 'border-border hover:border-primary/40'
                      }`}
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {addr.receiverName} · {addr.phone}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {addr.street}
                        {addr.ward ? `, ${addr.ward}` : ''}, {addr.province}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {showAddAddress && (
              <form
                onSubmit={handleCreateAddress}
                className="mt-4 grid gap-3 rounded-xl border border-dashed border-border bg-background/60 p-4 sm:grid-cols-2"
              >
                <div className="space-y-1">
                  <Label htmlFor="addr-name">Người nhận</Label>
                  <Input
                    id="addr-name"
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="min-h-[44px] rounded-xl bg-card"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-phone">Số điện thoại</Label>
                  <Input
                    id="addr-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912345678"
                    className="min-h-[44px] rounded-xl bg-card"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-province">Tỉnh / Thành phố (34 tỉnh mới)</Label>
                  <select
                    id="addr-province"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="flex min-h-[44px] w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                  >
                    {PROVINCES.map((p) => (
                      <option key={p.code} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-street">Địa chỉ chi tiết</Label>
                  <Input
                    id="addr-street"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="120 Nguyễn Huệ"
                    className="min-h-[44px] rounded-xl bg-card"
                    required
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" className="min-h-[40px] rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover">
                    Lưu địa chỉ
                  </Button>
                </div>
              </form>
            )}
          </section>

          {/* 2. Đơn con theo người bán */}
          {quote && (
            <section className="rounded-xl border border-border bg-card p-5 shadow-card">
              <h2 className="text-base font-semibold text-foreground">
                2. Tóm tắt đơn hàng ({quote.orders.length} đơn con)
              </h2>
              <div className="mt-4 space-y-4">
                {quote.orders.map((order, idx) => (
                  <div
                    key={order.seller.id}
                    className="rounded-xl border border-border bg-background/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Store className="h-4 w-4 text-primary" aria-hidden="true" />
                        Đơn #{idx + 1} · {order.seller.fullName}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-price">
                        Khoảng cách ~{order.shippingDistanceKm} km
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {order.items.map((item) => (
                        <div key={item.listingId} className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate text-foreground">{item.title}</span>
                          <span className="shrink-0 font-medium tabular-price">
                            {formatVnd(item.price)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 grid gap-1 border-t border-border pt-2.5 text-xs text-muted-foreground tabular-price">
                      <div className="flex justify-between">
                        <span>Phí vận chuyển</span>
                        <span>{formatVnd(order.shippingFee)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Phí bảo vệ người mua (2%)</span>
                        <span>{formatVnd(order.protectionFee)}</span>
                      </div>
                      {order.discount > 0 && (
                        <div className="flex justify-between text-primary">
                          <span>Giảm giá voucher</span>
                          <span>-{formatVnd(order.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1 text-sm font-semibold text-foreground">
                        <span>Tổng đơn con</span>
                        <span>{formatVnd(order.total)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Phương thức thanh toán (Không có COD) */}
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-base font-semibold text-foreground">
              3. Phương thức thanh toán (tiền vào Escrow)
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              ReLoop không hỗ trợ COD để đảm bảo tiền được giữ hộ an toàn cho cả
              người mua và người bán trong {BR.INSPECTION_HOURS} giờ kiểm hàng.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'VNPAY' as Provider,
                  label: 'VNPay Sandbox',
                  desc: 'Thẻ ATM / QR / Visa test',
                  Icon: CreditCard,
                },
                {
                  id: 'PAYOS' as Provider,
                  label: 'VietQR (PayOS)',
                  desc: 'Quét mã chuyển khoản động',
                  Icon: QrCode,
                },
                {
                  id: 'WALLET' as Provider,
                  label: 'Ví ReLoop',
                  desc: `Số dư: ${formatVnd(user?.wallet?.available ?? 0)}`,
                  Icon: Wallet,
                },
              ].map(({ id, label, desc, Icon }) => {
                const active = provider === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setProvider(id)}
                    className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-primary bg-accent/60'
                        : 'border-border hover:border-primary/40'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${active ? 'text-primary' : 'text-muted-foreground'}`}
                      aria-hidden="true"
                    />
                    <div className="mt-2">
                      <p className="text-sm font-semibold text-foreground">{label}</p>
                      <p className="text-[11px] text-muted-foreground tabular-price">
                        {desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Cột phải: Voucher + Tổng tiền */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 shadow-card">
            {quote && selectedAddressId && (
              <VoucherInput
                subtotal={quote.summary.subtotal}
                shippingFee={quote.summary.shippingFee}
                appliedCode={voucherCode}
                appliedDiscount={quote.summary.discount}
                onQuote={async (code) => {
                  const res = await fetchQuote(selectedAddressId, code);
                  if (!res?.voucher) {
                    return { valid: false, discount: 0, reason: 'Không thể kiểm tra mã' };
                  }
                  return res.voucher;
                }}
                onApply={(result) => {
                  if (!result) {
                    setVoucherCode(null);
                    void fetchQuote(selectedAddressId, null);
                  } else {
                    setVoucherCode(result.code);
                  }
                }}
              />
            )}

            {quote && (
              <div className="mt-5 space-y-2 border-t border-border pt-4 text-sm tabular-price">
                <div className="flex justify-between text-muted-foreground">
                  <span>Tiền hàng</span>
                  <span>{formatVnd(quote.summary.subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Phí vận chuyển</span>
                  <span>{formatVnd(quote.summary.shippingFee)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Phí bảo vệ người mua</span>
                  <span>{formatVnd(quote.summary.protectionFee)}</span>
                </div>
                {quote.summary.discount > 0 && (
                  <div className="flex justify-between font-medium text-primary">
                    <span>Giảm giá voucher</span>
                    <span>-{formatVnd(quote.summary.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                  <span>Tổng thanh toán</span>
                  <span className="text-primary">{formatVnd(quote.summary.grandTotal)}</span>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-start gap-2.5">
              <Checkbox
                id="escrow-terms"
                checked={acceptedTerms}
                onCheckedChange={(v) => setAcceptedTerms(v === true)}
                className="mt-0.5"
              />
              <Label
                htmlFor="escrow-terms"
                className="text-xs font-normal leading-relaxed text-muted-foreground"
              >
                Tôi đồng ý thanh toán vào tài khoản ký quỹ{' '}
                <strong className="text-foreground">ReLoop Escrow</strong> và kiểm
                hàng trong vòng {BR.INSPECTION_HOURS} giờ sau khi nhận.
              </Label>
            </div>

            <Button
              type="button"
              disabled={submitting || !quote || !selectedAddressId}
              onClick={() => void handlePlaceOrder()}
              className="mt-5 min-h-[46px] w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Đặt hàng &amp; Thanh toán
                </>
              )}
            </Button>
          </div>

          <EscrowBadge variant="card" />
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <RequireAuth>
      <CheckoutContent />
    </RequireAuth>
  );
}

