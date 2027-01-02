/**
 * Bộ lọc giao dịch ngoài sàn (BR-22):
 * Che SĐT Việt Nam, STK ngân hàng (9–16 chữ số), và link Zalo / Facebook / Telegram.
 */
const PHONE_REGEX = /(\+?84|0)(\s?|\.|-)?\d{2,3}(\s?|\.|-)?\d{3}(\s?|\.|-)?\d{3,4}/g;
const BANK_REGEX = /\b\d{9,16}\b/g;
const LINKS_REGEX = /(zalo\.me|facebook\.com|fb\.com|m\.me|t\.me)\S*/gi;

export function filterOffPlatformContent(input: string): {
  content: string;
  flagged: boolean;
} {
  let flagged = false;
  let content = input;

  for (const regex of [PHONE_REGEX, BANK_REGEX, LINKS_REGEX]) {
    regex.lastIndex = 0;
    if (regex.test(content)) {
      flagged = true;
      regex.lastIndex = 0;
      content = content.replace(regex, '***');
    }
  }

  return { content, flagged };
}
