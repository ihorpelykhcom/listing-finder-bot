import { InlineKeyboard, Keyboard } from 'grammy';
import { escapeHtml, truncatePlain } from '../../shared/html.ts';
import { MENU_LABELS } from '../../shared/menu-labels.ts';
import { formatPricePerSqm, formatPriceUsd } from '../../shared/time.ts';
import type { CarouselMode, DealType, Listing, ListingFilter, SortOption } from '../../shared/types.ts';

export const SORT_LABELS: Readonly<Record<SortOption, string>> = Object.freeze({
  newest: '🆕 Нові',
  price_asc: '💲 Дешевші',
  price_desc: '💎 Дорожчі',
  area_desc: '📐 Більші',
});

export function nextSortOption(current: SortOption = 'price_asc'): SortOption {
  const order: SortOption[] = ['price_asc', 'price_desc', 'newest', 'area_desc'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}

export function mainMenuKeyboard(): Keyboard {
  return new Keyboard()
    .text(MENU_LABELS.AI_SEARCH).text(MENU_LABELS.SEARCH).row()
    .text(MENU_LABELS.CATALOG).text(MENU_LABELS.FAVORITES).row()
    .text(MENU_LABELS.ALERTS)
    .resized();
}

export function phoneKeyboard(): Keyboard {
  return new Keyboard().requestContact('📱 Поділитися номером').resized().oneTime();
}

export function formatFilterSummary(filter: ListingFilter = {}): string {
  const parts: string[] = [];
  if (filter.dealType === 'rent') parts.push('🔑 Оренда');
  else if (filter.dealType === 'buy') parts.push('🏡 Купівля');
  if (filter.propertyType === 'house') parts.push('🏠 Будинок');
  else if (filter.propertyType === 'apartment') parts.push('🏢 Квартира');
  if (filter.district) parts.push(`📍 ${filter.district}`);
  if (filter.rooms !== undefined && filter.rooms !== null) {
    parts.push(filter.rooms >= 3 ? '🚪 3+ кімн.' : `🚪 ${filter.rooms} кімн.`);
  }
  if (filter.maxPriceUsd) parts.push(`💰 до $${new Intl.NumberFormat('en-US').format(filter.maxPriceUsd)}`);
  if (filter.petsAllowed) parts.push('🐾 з тваринами');
  if (filter.hasGenerator) parts.push('⚡ генератор');
  if (filter.nearMetro) parts.push('🚇 біля метро');
  return parts.length ? parts.join(' · ') : 'Будь-які параметри';
}

export interface ListingCaptionInput {
  title: string; deal_type: DealType; property_type: string; city: string; district: string;
  rooms: number; area_sqm: number; floor_info: string; price_usd: number; metro: string;
  pets_allowed: number; has_generator: number; near_metro: number; description: string;
}

export function formatListingCaption(
  listing: ListingCaptionInput,
  { prefix = '', maxLength = 1000 }: { prefix?: string; maxLength?: number } = {},
): string {
  const dealLabel = listing.deal_type === 'rent' ? '🔑 Оренда' : '🏡 Продаж';
  const typeLabel = listing.property_type === 'house' ? 'Будинок' : 'Квартира';
  const perSqm = formatPricePerSqm(listing.price_usd, listing.area_sqm);
  const priceLine = `${escapeHtml(formatPriceUsd(listing.price_usd, listing.deal_type))}${perSqm ? ` (${escapeHtml(perSqm)})` : ''}`;
  const tags = [
    listing.near_metro ? '🚇 Біля метро' : '',
    listing.has_generator ? '⚡ Автономність' : '',
    listing.pets_allowed ? '🐾 Можна з тваринами' : '',
  ].filter(Boolean);

  const headerLines = [
    `<b>${escapeHtml(truncatePlain(listing.title, 120))}</b>`,
    `${dealLabel} · ${typeLabel} · <b>${priceLine}</b>`,
    '',
    `📍 ${escapeHtml(truncatePlain(listing.city, 50))}, ${escapeHtml(truncatePlain(listing.district, 60))}${listing.metro ? ` · 🚇 ${escapeHtml(truncatePlain(listing.metro, 40))}` : ''}`,
    `📐 ${listing.area_sqm} м² · 🚪 ${listing.rooms} кімн.${listing.floor_info ? ` · ${escapeHtml(truncatePlain(listing.floor_info, 30))}` : ''}`,
    tags.length ? tags.join('  ') : '',
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

  const base = `${prefix}${headerLines.join('\n')}`;
  const remaining = Math.max(0, maxLength - base.length - 2);
  if (remaining <= 0 || !listing.description) return base;

  // Truncate raw plain text FIRST, then escape to HTML; shrink gently if entities expand past maxLength.
  let rawLimit = Math.min(420, remaining);
  let escapedDesc = escapeHtml(truncatePlain(listing.description, rawLimit));
  while (rawLimit > 0 && base.length + 2 + escapedDesc.length > maxLength) {
    rawLimit = Math.max(0, rawLimit - Math.max(16, Math.ceil((base.length + 2 + escapedDesc.length - maxLength) / 2)));
    escapedDesc = escapeHtml(truncatePlain(listing.description, rawLimit));
  }
  return escapedDesc ? `${base}\n\n${escapedDesc}` : base;
}

export interface ListingCardKeyboardParams {
  listing: Listing; mode: CarouselMode; index: number; total: number;
  photoIndex: number; isFav: boolean; sort?: SortOption;
}

export function listingCardKeyboard({
  listing, mode, index, total, photoIndex, isFav, sort = 'price_asc',
}: ListingCardKeyboardParams): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const photoCount = listing.photos?.length ?? 0;

  if (photoCount > 1) {
    const prevPhoto = (photoIndex - 1 + photoCount) % photoCount;
    const nextPhoto = (photoIndex + 1) % photoCount;
    keyboard
      .text('◀️ Фото', `lst:nav:${mode}:${index}:${prevPhoto}`)
      .text(`🖼 ${photoIndex + 1}/${photoCount}`, 'lst:noop')
      .text('Фото ▶️', `lst:nav:${mode}:${index}:${nextPhoto}`).row()
      .text(`📷 Усі ${photoCount} фото альбомом`, `lst:album:${listing.id}`).row();
  }

  keyboard
    .text(isFav ? '💔 З обраного' : '❤️ В обране', `lst:fav:${mode}:${index}:${photoIndex}:${listing.id}`)
    .text('📅 На перегляд', `lst:lead:${listing.id}`).row();

  if (total > 1) {
    const prevItem = (index - 1 + total) % total;
    const nextItem = (index + 1) % total;
    keyboard
      .text('⬅️ Попередній', `lst:nav:${mode}:${prevItem}:0`)
      .text(`${index + 1}/${total}`, 'lst:noop')
      .text('Наступний ➡️', `lst:nav:${mode}:${nextItem}:0`).row();
  }

  if (mode === 'search' || mode === 'ai') {
    keyboard
      .text(`Сорт: ${SORT_LABELS[sort]}`, `lst:sort:${mode}:${nextSortOption(sort)}`)
      .text('🔔 Підписка', 'lst:alert_save').row()
      .text('🔍 Змінити фільтр', 'flt:start');
  } else if (mode === 'all') {
    keyboard
      .text(`Сорт: ${SORT_LABELS[sort]}`, `lst:sort:${mode}:${nextSortOption(sort)}`)
      .text('🔍 Відкрити фільтр', 'flt:start');
  } else if (mode === 'fav' && total >= 2) {
    keyboard.text(`⚖️ Порівняти (${Math.min(3, total)})`, 'lst:compare');
  }

  return keyboard;
}

export function dealTypeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🔑 Оренда', 'flt:deal:rent')
    .text('🏡 Купівля', 'flt:deal:buy').row()
    .text('✨ Будь-який тип', 'flt:deal:any');
}

export function encodeDistrictCallback(index: number): string {
  return `flt:dist:${index}`;
}

export function districtKeyboard(districts: string[]): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  let cols = 0;
  districts.forEach((district, idx) => {
    keyboard.text(district, encodeDistrictCallback(idx));
    if (++cols % 2 === 0) keyboard.row();
  });
  if (cols % 2 !== 0) keyboard.row();
  keyboard.text('✨ Будь-який район', 'flt:dist:any').row();
  keyboard.text('← Назад', 'flt:start');
  return keyboard;
}

export function roomsKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('1 кімн.', 'flt:rooms:1').text('2 кімн.', 'flt:rooms:2').text('3+ кімн.', 'flt:rooms:3').row()
    .text('✨ Будь-які', 'flt:rooms:any').row()
    .text('← Назад', 'flt:step:district');
}

export function budgetKeyboard(dealType?: DealType | null): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  if (dealType === 'buy') {
    keyboard.text('до $100,000', 'flt:budget:100000').text('до $180,000', 'flt:budget:180000').row()
      .text('до $350,000', 'flt:budget:350000').text('✨ Будь-який', 'flt:budget:any').row();
  } else {
    keyboard.text('до $700', 'flt:budget:700').text('до $1,000', 'flt:budget:1000').row()
      .text('до $1,500', 'flt:budget:1500').text('✨ Будь-який', 'flt:budget:any').row();
  }
  return keyboard.text('← Назад', 'flt:step:rooms');
}

export function tagsKeyboard(filter: ListingFilter = {}): InlineKeyboard {
  return new InlineKeyboard()
    .text(`${filter.nearMetro ? '✅ ' : ''}🚇 Біля метро`, 'flt:tag:nearMetro').row()
    .text(`${filter.hasGenerator ? '✅ ' : ''}⚡ Генератор / автономність`, 'flt:tag:hasGenerator').row()
    .text(`${filter.petsAllowed ? '✅ ' : ''}🐾 Можна з тваринами`, 'flt:tag:petsAllowed').row()
    .text('🚀 Показати результати', 'flt:run').row()
    .text('← Назад', 'flt:step:budget');
}
