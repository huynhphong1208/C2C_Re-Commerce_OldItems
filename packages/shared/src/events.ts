export const DOMAIN_EVENTS = {
  USER_REGISTERED: 'user.registered',
  ORDER_PAID: 'order.paid',
  ORDER_SHIPPED: 'order.shipped',
  ORDER_DELIVERED: 'order.delivered',
  ORDER_COMPLETED: 'order.completed',
  ORDER_RELEASED: 'order.released',
  ORDER_CANCELLED: 'order.cancelled',
  ORDER_REFUNDED: 'order.refunded',
  DISPUTE_OPENED: 'dispute.opened',
  DISPUTE_RESOLVED: 'dispute.resolved',
  LISTING_APPROVED: 'listing.approved',
  LISTING_REJECTED: 'listing.rejected',
  REVIEW_CREATED: 'review.created',
  CART_UPDATED: 'cart.updated',
} as const;

export type DomainEventName = (typeof DOMAIN_EVENTS)[keyof typeof DOMAIN_EVENTS];

export interface UserRegisteredPayload {
  userId: number;
  email: string;
  referralCode?: string;
}

export interface OrderPaidPayload {
  orderIds: number[];
  paymentId: number;
  buyerId: number;
  sellerIds: number[];
  amount: number;
  utmSource?: string | null;
}

export interface OrderStepPayload {
  orderId: number;
  buyerId: number;
  sellerId: number;
}

export interface OrderCompletedPayload {
  orderId: number;
  buyerId: number;
  sellerId: number;
  subtotal: number;
}

export interface OrderReleasedPayload {
  orderId: number;
  sellerId: number;
  netAmount: number;
}

export interface OrderCancelledRefundedPayload {
  orderId: number;
  buyerId: number;
  sellerId: number;
  reason?: string;
  refundAmount?: number;
}

export interface DisputeOpenedPayload {
  disputeId: number;
  orderId: number;
  buyerId: number;
  sellerId: number;
}

export interface DisputeResolvedPayload {
  disputeId: number;
  orderId: number;
  buyerId: number;
  sellerId: number;
  result: string;
}

export interface ListingModeratedPayload {
  listingId: number;
  sellerId: number;
  reason?: string;
}

export interface ReviewCreatedPayload {
  reviewId: number;
  authorId: number;
  hasPhoto: boolean;
}

export interface CartUpdatedPayload {
  userId: number;
  listingIds: number[];
}

