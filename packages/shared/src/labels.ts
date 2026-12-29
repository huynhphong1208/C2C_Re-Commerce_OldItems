import {
  ConditionGrade,
  DisputeReason,
  DisputeStatus,
  KycStatus,
  ListingStatus,
  OrderStatus,
} from './enums';

export interface LabelMeta {
  label: string;
  badgeClass: string;
  description?: string;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, LabelMeta> = {
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  PAID_HELD: {
    label: 'Đã thanh toán (Đang ký quỹ)',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  SHIPPED: {
    label: 'Đang giao hàng',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  DELIVERED: {
    label: 'Đã giao (Đang kiểm hàng)',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  DISPUTED: {
    label: 'Đang khiếu nại',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
  COMPLETED: {
    label: 'Đã xác nhận hoàn tất',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  RELEASED: {
    label: 'Đã giải ngân',
    badgeClass: 'bg-green-100 text-green-800 border-green-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  CANCELLED_REFUNDED: {
    label: 'Đã hủy & hoàn tiền',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  PARTIAL_REFUND: {
    label: 'Hoàn tiền một phần',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
  },
};

export const CONDITION_GRADE_LABELS: Record<ConditionGrade, LabelMeta> = {
  NEW_TAG: {
    label: 'Mới nguyên tag',
    description: 'Chưa từng sử dụng, còn nguyên tem/mác',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  LIKE_NEW: {
    label: 'Như mới',
    description: 'Đã dùng 1–2 lần, không có lỗi',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  GOOD: {
    label: 'Tốt',
    description: 'Có dấu hiệu sử dụng nhẹ',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  FAIR: {
    label: 'Khá',
    description: 'Có lỗi nhỏ, đã mô tả và chụp ảnh lỗi rõ ràng',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  UPCYCLED: {
    label: 'Tái chế / Upcycle',
    description: 'Sản phẩm thiết kế lại từ đồ cũ',
    badgeClass: 'bg-lime-100 text-lime-800 border-lime-200',
  },
};

export const LISTING_STATUS_LABELS: Record<ListingStatus, LabelMeta> = {
  DRAFT: {
    label: 'Bản nháp',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  PENDING_REVIEW: {
    label: 'Chờ duyệt',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  ACTIVE: {
    label: 'Đang bán',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  RESERVED: {
    label: 'Đang giữ hàng',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  SOLD: {
    label: 'Đã bán',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
  HIDDEN: {
    label: 'Đã ẩn',
    badgeClass: 'bg-gray-100 text-gray-600 border-gray-200',
  },
};

export const DISPUTE_REASON_LABELS: Record<DisputeReason, LabelMeta> = {
  NOT_RECEIVED: {
    label: 'Không nhận được hàng',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
  NOT_AS_DESCRIBED: {
    label: 'Không đúng mô tả',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
  },
  COUNTERFEIT: {
    label: 'Nghi ngờ hàng giả',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  DAMAGED: {
    label: 'Hàng bị hư hỏng',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  MISSING_PARTS: {
    label: 'Thiếu phụ kiện / chi tiết',
    badgeClass: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  },
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, LabelMeta> = {
  OPEN: {
    label: 'Mới mở',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
  SELLER_RESPONDED: {
    label: 'Người bán đã phản hồi',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  UNDER_REVIEW: {
    label: 'Admin đang xem xét',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  RESOLVED_REFUND: {
    label: 'Đã xử lý: Hoàn toàn bộ',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  RESOLVED_PARTIAL: {
    label: 'Đã xử lý: Hoàn một phần',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  RESOLVED_REJECT: {
    label: 'Đã xử lý: Bác khiếu nại',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

export const KYC_STATUS_LABELS: Record<KycStatus, LabelMeta> = {
  NONE: {
    label: 'Chưa xác thực',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  PENDING: {
    label: 'Đang chờ duyệt',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  VERIFIED: {
    label: 'Đã xác thực eKYC',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
};

