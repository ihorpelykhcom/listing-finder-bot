import { InlineKeyboard } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import type { AdminDraft } from '../../shared/types.ts';

export function wizardDealKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🔑 Оренда', 'adm:add_deal:rent')
    .text('🏡 Продаж', 'adm:add_deal:buy').row()
    .text('✨ З тексту (ШІ)', 'adm:add_ai').row()
    .text('❌ Скасувати', 'adm:overview');
}

export function wizardPropertyTypeKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🏢 Квартира', 'adm:add_type:apartment')
    .text('🏠 Будинок', 'adm:add_type:house').row()
    .text('❌ Скасувати', 'adm:overview');
}

export function wizardFlagsKeyboard(draft: AdminDraft): InlineKeyboard {
  return new InlineKeyboard()
    .text(`${draft.nearMetro ? '✅ ' : ''}🚇 Біля метро`, 'adm:flag:nearMetro').row()
    .text(`${draft.hasGenerator ? '✅ ' : ''}⚡ Генератор / автономність`, 'adm:flag:hasGenerator').row()
    .text(`${draft.petsAllowed ? '✅ ' : ''}🐾 Можна з тваринами`, 'adm:flag:petsAllowed').row()
    .text('➡️ Далі (опис)', 'adm:flag:done')
    .text('❌ Скасувати', 'adm:overview');
}

export function wizardPhotosKeyboard(count: number): InlineKeyboard {
  const label = count > 0 ? `✅ Опублікувати (${count} фото)` : '✅ Опублікувати';
  return new InlineKeyboard()
    .text(label, 'adm:add_publish')
    .text('❌ Скасувати', 'adm:overview');
}

export function draftSummary(draft: AdminDraft): string {
  return [
    `<b>${escapeHtml(draft.title || '—')}</b>`,
    `${draft.dealType === 'buy' ? '🏡 Продаж' : '🔑 Оренда'} · ${draft.propertyType === 'house' ? 'Будинок' : 'Квартира'} · $${draft.priceUsd ?? '—'}`,
    `📍 ${escapeHtml(draft.city || 'Київ')}, ${escapeHtml(draft.district || '—')}${draft.metro ? ` · 🚇 ${escapeHtml(draft.metro)}` : ''}`,
    `📐 ${draft.areaSqm ?? '—'} м² · 🚪 ${draft.rooms ?? '—'} кімн.${draft.floorInfo ? ` · ${escapeHtml(draft.floorInfo)}` : ''}`,
  ].join('\n');
}
