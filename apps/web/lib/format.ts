export type ConditionGrade =
  | 'NEW_TAG'
  | 'LIKE_NEW'
  | 'GOOD'
  | 'FAIR'
  | 'UPCYCLED';

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatVnd(amount: number): string {
  return vndFormatter.format(amount);
}

export function calcDiscountPercent(
  price: number,
  originalPrice?: number | null,
): number | null {
  if (!originalPrice || originalPrice <= price) return null;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

export const CONDITION_META: Record<
  ConditionGrade,
  { label: string; description: string; className: string }
> = {
  NEW_TAG: {
    label: 'Mới nguyên tag',
    description: 'Chưa qua sử dụng, còn đầy đủ tag mác.',
    className: 'bg-[#E6F4EC] text-[#1E6B42] border-[#B7DFC7]',
  },
  LIKE_NEW: {
    label: 'Như mới',
    description: 'Đã sử dụng 1–2 lần, không có lỗi.',
    className: 'bg-[#EBF5FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  GOOD: {
    label: 'Tốt',
    description: 'Có dấu hiệu sử dụng nhẹ, tổng thể đẹp.',
    className: 'bg-[#FEF7E6] text-[#9A6700] border-[#F6DF9F]',
  },
  FAIR: {
    label: 'Khá',
    description: 'Có lỗi nhỏ, đã ghi chú và chụp ảnh lỗi.',
    className: 'bg-[#FCEAEA] text-[#B42318] border-[#F5C2C0]',
  },
  UPCYCLED: {
    label: 'Upcycle',
    description: 'Thiết kế tái chế độc bản từ đồ cũ.',
    className: 'bg-[#EFEAFF] text-[#5B21B6] border-[#DDD2FE]',
  },
};
