export const ALLOWED_TRACK_EVENTS = new Set<string>([
  'page_view',
  'product_view',
  'search',
  'filter_apply',
  'add_to_cart',
  'remove_from_cart',
  'begin_checkout',
  'add_payment_info',
  'purchase',
  'make_offer',
  'chat_start',
  'sign_up',
  'login',
  'campaign_view',
  'referral_click',
  'voucher_apply',
  'blog_view',
]);

export const MAX_TRACK_BATCH_SIZE = 50;

