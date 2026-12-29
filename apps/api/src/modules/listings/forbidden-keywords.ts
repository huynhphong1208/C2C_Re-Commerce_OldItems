/**
 * Danh sách từ khóa cấm tự động chặn tin (BR-12).
 * Khi phát hiện trong tiêu đề hoặc mô tả → lưu trạng thái REJECTED kèm lý do.
 */
export const FORBIDDEN_KEYWORDS = [
  'fake',
  'rep 1:1',
  'super fake',
  'hang nhai',
  'hàng nhái',
  'hang gia',
  'hàng giả',
  'sieu cap',
  'siêu cấp',
  'replica',
  'auth tuon',
  'tuon xuong',
];

export function findForbiddenKeyword(text: string): string | null {
  const normalized = text.toLowerCase();
  for (const kw of FORBIDDEN_KEYWORDS) {
    if (normalized.includes(kw)) {
      return kw;
    }
  }
  return null;
}
