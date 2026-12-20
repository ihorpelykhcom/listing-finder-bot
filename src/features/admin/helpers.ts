import type { LeadStatus, ListingStatus } from '../../shared/types.ts';
import { normalizeDistrict } from '../listings/helpers.ts';

export const LEAD_STATUS: Readonly<Record<LeadStatus, string>> = Object.freeze({
  new: '🔥 Нова',
  in_progress: '📞 В роботі',
  viewing: '📅 Перегляд',
  closed: '✅ Закрита',
});

export const LISTING_STATUS_LABEL: Readonly<Record<ListingStatus, string>> = Object.freeze({
  active: '🟢 Активний',
  paused: '⚪️ Пауза',
  sold: '🏷 Продано',
  rented: '🔑 Здано',
});

export interface ParsedAdminParams {
  district: string;
  rooms: number;
  areaSqm: number;
  priceUsd: number;
}

export function parseAdminParams(text: string): ParsedAdminParams | null {
  const parts = text.split(',').map((s) => s.trim());
  if (parts.length < 4) return null;
  const district = normalizeDistrict(parts[0]);
  const rooms = Number(parts[1]);
  const areaSqm = Number(parts[2]);
  const priceUsd = Number(parts[3]);
  if (!district) return null;
  if (!Number.isInteger(rooms) || rooms < 0) return null;
  if (!Number.isFinite(areaSqm) || areaSqm <= 0) return null;
  if (!Number.isInteger(priceUsd) || priceUsd <= 0) return null;
  return {
    district,
    rooms,
    areaSqm: Math.round(areaSqm),
    priceUsd,
  };
}

export function isValidHttpsPhotoUrl(input: string): boolean {
  try {
    const parsed = new URL(input.trim());
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
