'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MessageSquare, ShoppingBag, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { track } from '@/lib/tracking';
import { OfferModal } from '@/components/chat/OfferModal';
import { Button } from '@/components/ui/button';

interface ProductActionsProps {
  listingId: number;
  price: number;
  status: string;
}

export function ProductActions({ listingId, price, status }: ProductActionsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [offerOpen, setOfferOpen] = useState(false);

  useEffect(() => {
    track('product_view', { listingId, value: price });
  }, [listingId, price]);

  const unavailable = status !== 'ACTIVE';

  const requireLogin = () => {
    const next = encodeURIComponent(pathname || '/');
    router.push(`/dang-nhap?next=${next}`);
  };

  const handleAddToCart = async (goCheckout = false) => {
    if (!isAuthenticated) {
      requireLogin();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/cart', { listingId });
      track('add_to_cart', { listingId, value: price });
      if (goCheckout) {
        router.push('/gio-hang');
      } else {
        setNotice('Đã thêm sản phẩm vào giỏ hàng.');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.';
      setNotice(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleChat = async () => {
    if (!isAuthenticated) {
      requireLogin();
      return;
    }
    setBusy(true);
    try {
      const conv = await api.post<{ id: number }>('/conversations', { listingId });
      track('chat_start', { listingId });
      router.push(`/tai-khoan/tin-nhan?conv=${conv.id}`);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể bắt đầu chat');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          size="lg"
          disabled={unavailable || busy}
          onClick={() => handleAddToCart(true)}
          className="rounded-full font-semibold"
        >
          Mua ngay
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={unavailable || busy}
          onClick={() => handleAddToCart(false)}
          className="rounded-full font-semibold"
        >
          <ShoppingBag className="mr-1.5 h-4 w-4" />
          Thêm vào giỏ
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="secondary"
          disabled={unavailable}
          onClick={() => {
            if (!isAuthenticated) {
              requireLogin();
              return;
            }
            setOfferOpen(true);
          }}
          className="rounded-full"
        >
          <Tag className="mr-1.5 h-4 w-4" />
          Trả giá
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={handleChat}
          className="rounded-full"
        >
          <MessageSquare className="mr-1.5 h-4 w-4" />
          Chat người bán
        </Button>
      </div>

      <OfferModal
        open={offerOpen}
        onOpenChange={setOfferOpen}
        listingId={listingId}
        listingPrice={price}
      />

      {notice && (
        <p className="rounded-lg border border-border bg-secondary/70 px-3 py-2 text-xs text-foreground">
          {notice}
        </p>
      )}

      {/* Mobile sticky buy bar */}
      <div className="fixed bottom-16 left-0 right-0 z-30 flex items-center gap-2 border-t border-border bg-card/98 px-4 py-2.5 backdrop-blur md:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push('/tai-khoan/tin-nhan')}
          className="rounded-full px-4"
        >
          <MessageSquare className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={unavailable || busy}
          onClick={() => handleAddToCart(true)}
          className="flex-1 rounded-full font-semibold"
        >
          {unavailable ? 'Không còn hàng' : 'Mua ngay · Bảo vệ Escrow'}
        </Button>
      </div>
    </div>
  );
}
