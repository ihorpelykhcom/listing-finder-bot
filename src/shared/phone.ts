export function normalizePhone(rawInput: unknown): string | null {
  const cleaned = String(rawInput ?? '').trim().replace(/[\s()-]/g, '');
  if (!cleaned) return null;
  if (/^0\d{9}$/.test(cleaned)) return `+38${cleaned}`;
  if (/^380\d{9}$/.test(cleaned)) return `+${cleaned}`;
  if (/^\+?\d{10,15}$/.test(cleaned)) return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  return null;
}
