import type {
  AlertMatchCriteria,
  Listing,
  ListingMatchTarget,
  ListingRow,
} from '../../shared/types.ts';

export function parsePhotos(photosJson: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(photosJson || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((p): p is string => typeof p === 'string' && Boolean(p.trim()))
      : [];
  } catch {
    return [];
  }
}

export function normalizeDistrict(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function hydrateListing(row: ListingRow | null | undefined): Listing | null {
  if (!row) return null;
  return { ...row, photos: parsePhotos(row.photos_json) };
}

export function doesListingMatchAlert(listing: ListingMatchTarget, alert: AlertMatchCriteria): boolean {
  if (alert.deal_type && listing.deal_type !== alert.deal_type) return false;
  if (alert.district) {
    if (normalizeDistrict(listing.district).toLowerCase() !== normalizeDistrict(alert.district).toLowerCase()) {
      return false;
    }
  }
  if (alert.rooms !== null && alert.rooms !== undefined) {
    if (alert.rooms >= 3 ? listing.rooms < 3 : listing.rooms !== alert.rooms) return false;
  }
  if (alert.max_price_usd && listing.price_usd > alert.max_price_usd) return false;
  if (alert.pets_allowed && !listing.pets_allowed) return false;
  if (alert.has_generator && !listing.has_generator) return false;
  if (alert.near_metro && !listing.near_metro) return false;
  return true;
}
