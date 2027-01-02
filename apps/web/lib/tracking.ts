export const TRACK_EVENTS = {
  PAGE_VIEW: 'page_view',
  PRODUCT_VIEW: 'product_view',
  SEARCH: 'search',
  FILTER_APPLY: 'filter_apply',
  ADD_TO_CART: 'add_to_cart',
  REMOVE_FROM_CART: 'remove_from_cart',
  BEGIN_CHECKOUT: 'begin_checkout',
  ADD_PAYMENT_INFO: 'add_payment_info',
  PURCHASE: 'purchase',
  MAKE_OFFER: 'make_offer',
  CHAT_START: 'chat_start',
  SIGN_UP: 'sign_up',
  LOGIN: 'login',
  CAMPAIGN_VIEW: 'campaign_view',
  REFERRAL_CLICK: 'referral_click',
  VOUCHER_APPLY: 'voucher_apply',
  BLOG_VIEW: 'blog_view',
} as const;

export type TrackProps = {
  listingId?: number;
  orderId?: number;
  value?: number;
  [k: string]: unknown;
};

interface QueuedEvent {
  name: string;
  pageUrl: string;
  referrer: string;
  listingId?: number;
  orderId?: number;
  value?: number;
  props: Record<string, unknown>;
}

const ENDPOINT = '/api/v1/track';
const MAX_BATCH = 10;
const FLUSH_DELAY_MS = 2000;

const queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

function scheduleFlush() {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushTracking();
  }, FLUSH_DELAY_MS);
}

export function flushTracking(): void {
  if (typeof window === 'undefined' || queue.length === 0) return;
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  const batch = queue.splice(0, queue.length);
  const payload = JSON.stringify(batch);

  try {
    if (navigator.sendBeacon) {
      const ok = navigator.sendBeacon(
        ENDPOINT,
        new Blob([payload], { type: 'application/json' }),
      );
      if (ok) return;
    }
  } catch {
    // fallback to fetch keepalive
  }

  void fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    credentials: 'include',
    keepalive: true,
  }).catch(() => undefined);
}

function bindLifecycleListeners() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushTracking();
  });
  window.addEventListener('pagehide', () => flushTracking());
}

export function track(name: string, props: TrackProps = {}): void {
  if (typeof window === 'undefined') return;
  bindLifecycleListeners();

  const { listingId, orderId, value, ...rest } = props;
  queue.push({
    name,
    pageUrl: `${window.location.pathname}${window.location.search}`,
    referrer: document.referrer || '',
    ...(typeof listingId === 'number' ? { listingId } : {}),
    ...(typeof orderId === 'number' ? { orderId } : {}),
    ...(typeof value === 'number' ? { value } : {}),
    props: rest,
  });

  if (queue.length >= MAX_BATCH) {
    flushTracking();
  } else {
    scheduleFlush();
  }
}
