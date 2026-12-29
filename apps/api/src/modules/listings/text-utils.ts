/**
 * Bỏ dấu tiếng Việt để phục vụ tạo slug và cột searchText tìm kiếm không dấu.
 */
export function removeVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function slugifyVietnamese(input: string): string {
  return removeVietnameseAccents(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function buildSearchText(parts: Array<string | null | undefined>): string {
  return removeVietnameseAccents(
    parts.filter((p): p is string => Boolean(p && p.trim())).join(' '),
  )
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
