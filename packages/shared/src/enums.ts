export const Role = {
  USER: 'USER',
  MODERATOR: 'MODERATOR',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const KycStatus = {
  NONE: 'NONE',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type KycStatus = (typeof KycStatus)[keyof typeof KycStatus];

export const OrderStatus = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PAID_HELD: 'PAID_HELD',
  SHIPPED: 'SHIPPED',
  DELIVERED: 'DELIVERED',
  DISPUTED: 'DISPUTED',
  COMPLETED: 'COMPLETED',
  RELEASED: 'RELEASED',
  CANCELLED: 'CANCELLED',
  CANCELLED_REFUNDED: 'CANCELLED_REFUNDED',
  REFUNDED: 'REFUNDED',
  PARTIAL_REFUND: 'PARTIAL_REFUND',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const PaymentProvider = {
  VNPAY: 'VNPAY',
  PAYOS: 'PAYOS',
  WALLET: 'WALLET',
} as const;
export type PaymentProvider = (typeof PaymentProvider)[keyof typeof PaymentProvider];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const EscrowStatus = {
  HELD: 'HELD',
  RELEASED: 'RELEASED',
  REFUNDED: 'REFUNDED',
  PARTIAL_REFUNDED: 'PARTIAL_REFUNDED',
} as const;
export type EscrowStatus = (typeof EscrowStatus)[keyof typeof EscrowStatus];

export const LedgerAccount = {
  BUYER_EXTERNAL: 'BUYER_EXTERNAL',
  ESCROW_HOLDING: 'ESCROW_HOLDING',
  SELLER_WALLET: 'SELLER_WALLET',
  BUYER_WALLET: 'BUYER_WALLET',
  PLATFORM_REVENUE: 'PLATFORM_REVENUE',
  PAYOUT_EXTERNAL: 'PAYOUT_EXTERNAL',
} as const;
export type LedgerAccount = (typeof LedgerAccount)[keyof typeof LedgerAccount];

export const DisputeReason = {
  NOT_RECEIVED: 'NOT_RECEIVED',
  NOT_AS_DESCRIBED: 'NOT_AS_DESCRIBED',
  COUNTERFEIT: 'COUNTERFEIT',
  DAMAGED: 'DAMAGED',
  MISSING_PARTS: 'MISSING_PARTS',
} as const;
export type DisputeReason = (typeof DisputeReason)[keyof typeof DisputeReason];

export const DisputeStatus = {
  OPEN: 'OPEN',
  SELLER_RESPONDED: 'SELLER_RESPONDED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED_REFUND: 'RESOLVED_REFUND',
  RESOLVED_PARTIAL: 'RESOLVED_PARTIAL',
  RESOLVED_REJECT: 'RESOLVED_REJECT',
} as const;
export type DisputeStatus = (typeof DisputeStatus)[keyof typeof DisputeStatus];

export const WithdrawalStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type WithdrawalStatus = (typeof WithdrawalStatus)[keyof typeof WithdrawalStatus];

export const ConditionGrade = {
  NEW_TAG: 'NEW_TAG',
  LIKE_NEW: 'LIKE_NEW',
  GOOD: 'GOOD',
  FAIR: 'FAIR',
  UPCYCLED: 'UPCYCLED',
} as const;
export type ConditionGrade = (typeof ConditionGrade)[keyof typeof ConditionGrade];

export const ListingStatus = {
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  ACTIVE: 'ACTIVE',
  RESERVED: 'RESERVED',
  SOLD: 'SOLD',
  REJECTED: 'REJECTED',
  HIDDEN: 'HIDDEN',
} as const;
export type ListingStatus = (typeof ListingStatus)[keyof typeof ListingStatus];

export const OfferStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  COUNTERED: 'COUNTERED',
  EXPIRED: 'EXPIRED',
  USED: 'USED',
} as const;
export type OfferStatus = (typeof OfferStatus)[keyof typeof OfferStatus];

export const VoucherType = {
  PERCENT: 'PERCENT',
  FIXED: 'FIXED',
  FREESHIP: 'FREESHIP',
} as const;
export type VoucherType = (typeof VoucherType)[keyof typeof VoucherType];

export const VoucherScope = {
  PLATFORM: 'PLATFORM',
  SHOP: 'SHOP',
} as const;
export type VoucherScope = (typeof VoucherScope)[keyof typeof VoucherScope];

export const CampaignType = {
  LANDING: 'LANDING',
  FLASH_SALE: 'FLASH_SALE',
} as const;
export type CampaignType = (typeof CampaignType)[keyof typeof CampaignType];

export const ReferralStatus = {
  REGISTERED: 'REGISTERED',
  CONVERTED: 'CONVERTED',
  REJECTED: 'REJECTED',
} as const;
export type ReferralStatus = (typeof ReferralStatus)[keyof typeof ReferralStatus];

