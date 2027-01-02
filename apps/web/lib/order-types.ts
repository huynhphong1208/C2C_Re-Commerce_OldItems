import type { OrderStatus } from '@reloop/shared';

export interface OrderItemView {
  id: number;
  listingId: number;
  titleSnapshot: string;
  priceSnapshot: number;
  offerId: number | null;
  listing: {
    id: number;
    slug: string;
    conditionGrade?: string;
    weightG?: number;
    images: Array<{ url: string }>;
  };
}

export interface OrderPartyView {
  id: number;
  username: string;
  fullName: string;
  phone?: string | null;
  avatarUrl: string | null;
  reputationScore?: number;
  createdAt?: string;
}

export interface OrderSummaryView {
  id: number;
  code: string;
  buyerId: number;
  sellerId: number;
  status: OrderStatus;
  subtotal: number;
  shippingFee: number;
  protectionFee: number;
  discount: number;
  total: number;
  commissionRate: number;
  commission: number;
  shipDeadline: string | null;
  deliveredAt: string | null;
  inspectionDeadline: string | null;
  completedAt: string | null;
  releasedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  verifyCode: string | null;
  items: OrderItemView[];
  buyer: OrderPartyView;
  seller: OrderPartyView;
  escrow: {
    status: 'HELD' | 'RELEASED' | 'REFUNDED' | 'PARTIAL_REFUNDED';
    amountHeld: number;
    refundedAmount: number;
  } | null;
  shipment: {
    carrier: string;
    trackingCode: string;
    handoverToken?: string;
    distanceKm?: number;
    weightG?: number;
    shippedAt: string;
    deliveredAt: string | null;
  } | null;
  payment: {
    code?: string;
    provider: string;
    status: string;
    paidAt: string | null;
  };
}

export interface OrderHistoryView {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorId: number | null;
  note: string | null;
  createdAt: string;
}

export interface OrderDetailView extends OrderSummaryView {
  addressSnapshot: {
    receiverName?: string;
    phone?: string;
    street?: string;
    ward?: string;
    district?: string;
    province?: string;
    lat?: number;
    lng?: number;
  };
  province: string;
  voucherCode: string | null;
  hasReviewed: boolean;
  review: { id: number; rating: number; createdAt: string } | null;
  estimatedSellerNet: number;
  effectiveCommission: number;
  history: OrderHistoryView[];
  dispute: {
    id: number;
    openedById: number;
    reason: string;
    description: string;
    status: string;
    sellerResponse: string | null;
    sellerProposal: number | null;
    sellerRespondedAt: string | null;
    resolution: string | null;
    refundAmount: number | null;
    sellerDeadline: string;
    slaDeadline: string;
    createdAt: string;
    resolvedAt: string | null;
    evidences: Array<{
      id: number;
      uploaderId: number;
      url: string;
      type: string;
      createdAt: string;
    }>;
  } | null;
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function formatDateTimeVN(value?: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatAddressSnapshot(
  addr: OrderDetailView['addressSnapshot'],
  fallbackProvince: string,
): string {
  const parts = [
    addr?.street,
    addr?.ward,
    addr?.district,
    addr?.province || fallbackProvince,
  ].filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  return parts.join(', ') || fallbackProvince;
}

