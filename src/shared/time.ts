import type { DealType } from './types.ts';

export function formatDateTime(timestamp: number, timeZone: string): string {
  return new Intl.DateTimeFormat('uk-UA', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp * 1000));
}

export function formatPriceUsd(priceUsd: number, dealType: DealType | string | null): string {
  const formatted = new Intl.NumberFormat('en-US').format(priceUsd);
  return dealType === 'rent' ? `$${formatted}/міс` : `$${formatted}`;
}

export function formatPricePerSqm(priceUsd: number, areaSqm: number): string {
  if (!Number.isFinite(priceUsd) || !Number.isFinite(areaSqm) || areaSqm <= 0) return '';
  const perSqm = Math.round(priceUsd / areaSqm);
  return `$${new Intl.NumberFormat('en-US').format(perSqm)}/м²`;
}
