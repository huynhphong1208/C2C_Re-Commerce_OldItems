'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Send, ShoppingBag, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { formatVnd } from '@/lib/format';
import { getSocket } from '@/lib/socket';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface OfferData {
  id: number;
  listingId: number;
  buyerId: number;
  amount: number;
  counterAmount: number | null;
  status: string;
  expiresAt: string | null;
}

interface MessageData {
  id: number;
  conversationId: number;
  senderId: number;
  type: 'TEXT' | 'OFFER' | 'SYSTEM';
  content: string;
  flagged: boolean;
  offerId: number | null;
  offer?: OfferData | null;
  createdAt: string;
}

interface ConvListing {
  id: number;
  title: string;
  slug: string;
  price: number;
  status: string;
  sellerId?: number;
  images?: Array<{ url: string }>;
}

interface ConversationSummary {
  id: number;
  listingId: number | null;
  buyerId: number;
  sellerId: number;
  lastMessageAt: string;
  listing: ConvListing | null;
  otherUser: { id: number; username: string; fullName: string; avatarUrl: string | null } | null;
  lastMessage: MessageData | null;
  unreadCount: number;
}

function ChatInboxInner() {
  const router = useRouter();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialConv = Number(searchParams.get('conv')) || null;

  const [convs, setConvs] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<number | null>(initialConv);
  const [activeListing, setActiveListing] = useState<ConvListing | null>(null);
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [counterDraft, setCounterDraft] = useState<Record<number, string>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConvs = useCallback(async () => {
    try {
      const data = await api.get<ConversationSummary[]>('/conversations');
      setConvs(Array.isArray(data) ? data : []);
      if (!activeId && Array.isArray(data) && data.length > 0) {
        setActiveId(initialConv ?? data[0].id);
      }
    } catch {
      // ignore
    }
  }, [activeId, initialConv]);

  const loadMessages = useCallback(async (convId: number) => {
    try {
      const data = await api.get<{
        conversation: { listing: ConvListing | null };
        messages: MessageData[];
      }>(`/conversations/${convId}/messages`);
      setActiveListing(data.conversation?.listing ?? null);
      setMessages(data.messages ?? []);
      await api.patch(`/conversations/${convId}/read`).catch(() => {});
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    loadConvs();
  }, [loadConvs]);

  useEffect(() => {
    if (activeId) {
      loadMessages(activeId);
    }
  }, [activeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!activeId) return;
    let mounted = true;
    let cleanup: (() => void) | undefined;

    getSocket().then((sock) => {
      if (!sock || !mounted) return;
      sock.emit('conv:join', { conversationId: activeId });

      const onChatNew = (msg: MessageData) => {
        if (msg.conversationId !== activeId) {
          loadConvs();
          return;
        }
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
        );
      };

      const onOfferUpdate = (offer: OfferData) => {
        setMessages((prev) =>
          prev.map((m) => (m.offerId === offer.id ? { ...m, offer } : m)),
        );
      };

      sock.on('chat:new', onChatNew);
      sock.on('offer:update', onOfferUpdate);

      cleanup = () => {
        sock.emit('conv:leave', { conversationId: activeId });
        sock.off('chat:new', onChatNew);
        sock.off('offer:update', onOfferUpdate);
      };
    });

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, [activeId, loadConvs]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await api.post<{ message: MessageData; systemWarning: MessageData | null }>(
        `/conversations/${activeId}/messages`,
        { content: draft.trim() },
      );
      setMessages((prev) => {
        const next = [...prev];
        if (!next.some((m) => m.id === res.message.id)) next.push(res.message);
        if (res.systemWarning && !next.some((m) => m.id === res.systemWarning!.id)) {
          next.push(res.systemWarning);
        }
        return next;
      });
      setDraft('');
      loadConvs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Gửi tin thất bại');
    } finally {
      setSending(false);
    }
  };

  const handleOfferAction = async (
    offerId: number,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
  ) => {
    try {
      const payload: { action: string; counterAmount?: number } = { action };
      if (action === 'COUNTER') {
        const amt = Number(counterDraft[offerId]);
        if (!amt) {
          toast.error('Nhập giá trả ngược hợp lệ');
          return;
        }
        payload.counterAmount = amt;
      }
      const updated = await api.patch<OfferData>(`/offers/${offerId}`, payload);
      setMessages((prev) =>
        prev.map((m) => (m.offerId === updated.id ? { ...m, offer: updated } : m)),
      );
      toast.success(
        action === 'ACCEPT'
          ? 'Đã chấp nhận đề nghị! Người mua có 24h để thanh toán.'
          : action === 'REJECT'
          ? 'Đã từ chối đề nghị.'
          : 'Đã gửi giá trả ngược.',
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Không thể xử lý đề nghị');
    }
  };

  const handleBuyWithOffer = async (offer: OfferData) => {
    try {
      await api.post('/cart', { listingId: offer.listingId, offerId: offer.id });
      toast.success('Đã thêm sản phẩm vào giỏ theo giá offer!');
      router.push('/gio-hang');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Không thể thêm vào giỏ hàng');
    }
  };

  const activeConv = convs.find((c) => c.id === activeId);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        Tin nhắn &amp; Offer
      </h1>

      <div className="grid min-h-[540px] overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-12">
        {/* Conversation list */}
        <aside className="max-h-[260px] overflow-y-auto border-b border-border md:col-span-4 md:max-h-[580px] md:border-b-0 md:border-r">
          {convs.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Chưa có hội thoại nào. Hãy chat với người bán từ trang sản phẩm.
            </p>
          ) : (
            convs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`flex w-full cursor-pointer items-center gap-3 border-b border-border/60 p-3.5 text-left transition hover:bg-secondary/60 ${
                  c.id === activeId ? 'bg-accent/60' : ''
                }`}
              >
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary">
                  {c.listing?.images?.[0]?.url && (
                    <img
                      src={c.listing.images[0].url}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {c.otherUser?.fullName || c.otherUser?.username || 'Thành viên'}
                    </p>
                    {c.unreadCount > 0 && (
                      <span className="rounded-full bg-cta px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.lastMessage?.content || c.listing?.title || 'Bắt đầu trò chuyện'}
                  </p>
                </div>
              </button>
            ))
          )}
        </aside>

        {/* Chat thread */}
        <section className="flex flex-col md:col-span-8 md:max-h-[580px]">
          {!activeId ? (
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-muted-foreground">
              Chọn một hội thoại để bắt đầu.
            </div>
          ) : (
            <>
              {/* Product header */}
              {activeListing && (
                <Link
                  href={`/san-pham/${activeListing.slug}`}
                  className="flex items-center gap-3 border-b border-border bg-secondary/40 px-4 py-2.5 transition hover:bg-secondary/70"
                >
                  {activeListing.images?.[0]?.url && (
                    <img
                      src={activeListing.images[0].url}
                      alt={activeListing.title}
                      className="h-10 w-10 rounded object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {activeListing.title}
                    </p>
                    <p className="text-xs font-bold text-primary tabular-price">
                      {formatVnd(activeListing.price)}
                    </p>
                  </div>
                </Link>
              )}

              {/* Messages */}
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((m) => {
                  const mine = user?.id === m.senderId;

                  if (m.type === 'SYSTEM') {
                    return (
                      <div
                        key={m.id}
                        className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>{m.content}</span>
                      </div>
                    );
                  }

                  if (m.type === 'OFFER' && m.offer) {
                    const o = m.offer;
                    const isSeller = activeConv?.sellerId === user?.id;
                    const isBuyer = o.buyerId === user?.id;
                    const canSellerRespond = isSeller && o.status === 'PENDING';
                    const canBuyerRespond = isBuyer && o.status === 'COUNTERED';

                    return (
                      <div
                        key={m.id}
                        className="mx-auto max-w-sm rounded-xl border border-primary/30 bg-accent/50 p-3.5 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                            <Tag className="h-3.5 w-3.5" />
                            Đề nghị trả giá
                          </span>
                          <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold uppercase text-foreground">
                            {o.status}
                          </span>
                        </div>
                        <p className="mt-1.5 text-lg font-bold text-foreground tabular-price">
                          {formatVnd(o.status === 'COUNTERED' && o.counterAmount ? o.counterAmount : o.amount)}
                        </p>
                        {o.status === 'COUNTERED' && o.counterAmount && (
                          <p className="text-[11px] text-muted-foreground">
                            Giá gốc đề nghị: {formatVnd(o.amount)} · Trả ngược: {formatVnd(o.counterAmount)}
                          </p>
                        )}
                        {isBuyer && o.status === 'ACCEPTED' && (
                          <Button
                            size="sm"
                            className="mt-3 w-full"
                            onClick={() => handleBuyWithOffer(o)}
                          >
                            <ShoppingBag className="mr-1.5 h-3.5 w-3.5" />
                            Mua ngay với giá offer
                          </Button>
                        )}
                        {(canSellerRespond || canBuyerRespond) && (
                          <div className="mt-3 space-y-2">
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="flex-1"
                                onClick={() => handleOfferAction(o.id, 'ACCEPT')}
                              >
                                <Check className="mr-1 h-3.5 w-3.5" />
                                Chấp nhận
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1"
                                onClick={() => handleOfferAction(o.id, 'REJECT')}
                              >
                                <X className="mr-1 h-3.5 w-3.5" />
                                Từ chối
                              </Button>
                            </div>
                            {canSellerRespond && (
                              <div className="flex gap-2">
                                <Input
                                  type="number"
                                  step={5000}
                                  placeholder="Trả giá ngược (₫)"
                                  value={counterDraft[o.id] ?? ''}
                                  onChange={(e) =>
                                    setCounterDraft((prev) => ({
                                      ...prev,
                                      [o.id]: e.target.value,
                                    }))
                                  }
                                  className="h-8 bg-card text-xs tabular-price"
                                />
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleOfferAction(o.id, 'COUNTER')}
                                >
                                  Gửi
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-foreground'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                        {m.flagged && (
                          <p className="mt-1 text-[10px] opacity-80">
                            Đã ẩn thông tin liên hệ ngoài sàn
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-border p-3"
              >
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Nhập tin nhắn (không gửi SĐT/STK để được bảo vệ Escrow)..."
                  className="rounded-full"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={sending || !draft.trim()}
                  className="shrink-0 rounded-full"
                  aria-label="Gửi tin nhắn"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ChatInboxPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Đang tải tin nhắn...
        </div>
      }
    >
      <ChatInboxInner />
    </Suspense>
  );
}
