import { InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { safeEditOrReply } from '../../shared/telegram.ts';
import { formatDateTime, formatPricePerSqm, formatPriceUsd } from '../../shared/time.ts';
import type { AppConfig, ListingStatus } from '../../shared/types.ts';
import { LEAD_STATUS, LISTING_STATUS_LABEL } from './helpers.ts';
import type { AdminRepository } from './repository.ts';

export { LEAD_STATUS };
const PAGE_SIZE = 8;

export function mainAdminKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('🔥 Заявки (ліди)', 'adm:leads:0')
    .text('🏠 Об’єкти', 'adm:items:0').row()
    .text('➕ Додати об’єкт', 'adm:add_start')
    .text('🔄 Оновити', 'adm:overview');
}

function itemStatusBadge(item: { active: number; status?: ListingStatus }): string {
  const status = item.status ?? (item.active ? 'active' : 'paused');
  return LISTING_STATUS_LABEL[status] ?? (item.active ? '🟢 Активний' : '⚪️ Пауза');
}

export function createAdminViews(adminRepository: AdminRepository, config: AppConfig) {
  return {
    async renderOverview(ctx: Context, edit = false): Promise<void> {
      const stats = await adminRepository.getAnalytics();
      const text = [
        `🛠 <b>Панель рієлтора · ${escapeHtml(config.agencyName)}</b>`,
        '',
        `🏠 Активних об’єктів: <b>${stats.activeListings}</b>`,
        `🔥 Нових заявок: <b>${stats.newLeads}</b> (усього: ${stats.totalLeads})`,
        `🔔 Активних підписок на фільтри: <b>${stats.activeAlerts}</b>`,
      ].join('\n');
      await safeEditOrReply(ctx, text, { parse_mode: 'HTML', reply_markup: mainAdminKeyboard() }, { edit });
    },

    async renderLeads(ctx: Context, page = 0, edit = true): Promise<void> {
      const { total, items } = await adminRepository.listLeadsPage(page, PAGE_SIZE);
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const safePage = Math.min(Math.max(0, page), totalPages - 1);
      const lines = items.map((lead) => (
        `<b>#${lead.id}</b> · ${LEAD_STATUS[lead.status] || lead.status}\n🏠 ${escapeHtml(lead.listing_title || `Об’єкт #${lead.listing_id}`)} (${lead.price_usd ? escapeHtml(formatPriceUsd(lead.price_usd, lead.deal_type)) : '—'})\n👤 ${escapeHtml(lead.client_name)} · ${escapeHtml(lead.client_phone)}`
      ));
      const text = `🔥 <b>Заявки на перегляд</b> (${total}) · стор. ${safePage + 1}/${totalPages}\n\n${lines.length ? lines.join('\n\n') : 'Заявок поки немає.'}`;
      const keyboard = new InlineKeyboard();
      items.forEach((lead, idx) => {
        keyboard.text(`#${lead.id}`, `adm:lead:${lead.id}:${safePage}`);
        if ((idx + 1) % 4 === 0) keyboard.row();
      });
      if (items.length % 4 !== 0) keyboard.row();
      if (totalPages > 1) {
        if (safePage > 0) keyboard.text('◀️ Назад', `adm:leads:${safePage - 1}`);
        if (safePage < totalPages - 1) keyboard.text('Далі ▶️', `adm:leads:${safePage + 1}`);
        keyboard.row();
      }
      keyboard.text('🔄 Оновити', `adm:leads:${safePage}`).text('← Панель', 'adm:overview');
      await safeEditOrReply(ctx, text, { parse_mode: 'HTML', reply_markup: keyboard }, { edit });
    },

    async renderLeadDetail(ctx: Context, leadId: number, backPage = 0, edit = true): Promise<void> {
      const lead = await adminRepository.findLeadById(leadId);
      if (!lead) {
        await safeEditOrReply(ctx, 'Заявку не знайдено.', {
          reply_markup: new InlineKeyboard().text('← До заявок', `adm:leads:${backPage}`),
        }, { edit });
        return;
      }
      const text = [
        `📋 <b>Заявка #${lead.id}</b> · ${LEAD_STATUS[lead.status] || lead.status}`,
        '',
        `🏠 Об’єкт #${lead.listing_id}: <b>${escapeHtml(lead.listing_title || '—')}</b>`,
        lead.district && lead.price_usd ? `📍 ${escapeHtml(lead.district)} · ${escapeHtml(formatPriceUsd(lead.price_usd, lead.deal_type))}` : '',
        `👤 Клієнт: ${escapeHtml(lead.client_name)}`,
        `📱 Телефон: <code>${escapeHtml(lead.client_phone)}</code>`,
        lead.preferred_time ? `🕒 Зручний час: ${escapeHtml(lead.preferred_time)}` : '',
        `📅 Створено: ${escapeHtml(formatDateTime(lead.created_at, config.timeZone))}`,
      ].filter(Boolean).join('\n');
      const keyboard = new InlineKeyboard()
        .text('🔥 Нова', `adm:lead_st:${lead.id}:new:${backPage}`)
        .text('📞 В роботі', `adm:lead_st:${lead.id}:in_progress:${backPage}`).row()
        .text('📅 Перегляд', `adm:lead_st:${lead.id}:viewing:${backPage}`)
        .text('✅ Закрити', `adm:lead_st:${lead.id}:closed:${backPage}`).row()
        .text('← До заявок', `adm:leads:${backPage}`);
      await safeEditOrReply(ctx, text, { parse_mode: 'HTML', reply_markup: keyboard }, { edit });
    },

    async renderItems(ctx: Context, page = 0, edit = true): Promise<void> {
      const { total, items } = await adminRepository.listListingsPage(page, PAGE_SIZE);
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const safePage = Math.min(Math.max(0, page), totalPages - 1);
      const lines = items.map((item) => {
        const badge = itemStatusBadge(item);
        return `${badge.split(' ')[0]} #${item.id} · <b>${escapeHtml(item.title)}</b> · ${escapeHtml(formatPriceUsd(item.price_usd, item.deal_type))} · 📷 ${item.photos.length}`;
      });
      const text = `🏠 <b>База об’єктів</b> (${total}) · стор. ${safePage + 1}/${totalPages}\n\n${lines.length ? lines.join('\n') : 'Об’єктів ще немає.'}`;
      const keyboard = new InlineKeyboard();
      for (const item of items) {
        const icon = itemStatusBadge(item).split(' ')[0];
        keyboard.text(`${icon} #${item.id} ${item.district} · $${item.price_usd}`, `adm:item:${item.id}:${safePage}`).row();
      }
      if (totalPages > 1) {
        if (safePage > 0) keyboard.text('◀️ Назад', `adm:items:${safePage - 1}`);
        if (safePage < totalPages - 1) keyboard.text('Далі ▶️', `adm:items:${safePage + 1}`);
        keyboard.row();
      }
      keyboard.text('➕ Додати об’єкт', 'adm:add_start').text('← Панель', 'adm:overview');
      await safeEditOrReply(ctx, text, { parse_mode: 'HTML', reply_markup: keyboard }, { edit });
    },

    async renderItemDetail(ctx: Context, itemId: number, backPage = 0, edit = true): Promise<void> {
      const item = await adminRepository.findListingById(itemId);
      if (!item) {
        await safeEditOrReply(ctx, 'Об’єкт не знайдено.', {
          reply_markup: new InlineKeyboard().text('← До об’єктів', `adm:items:${backPage}`),
        }, { edit });
        return;
      }
      const perSqm = formatPricePerSqm(item.price_usd, item.area_sqm);
      const text = [
        `🏠 <b>Об’єкт #${item.id}</b> · ${itemStatusBadge(item)}`,
        `<b>${escapeHtml(item.title)}</b>`,
        `${escapeHtml(formatPriceUsd(item.price_usd, item.deal_type))}${perSqm ? ` (${escapeHtml(perSqm)})` : ''}`,
        `📍 ${escapeHtml(item.city)}, ${escapeHtml(item.district)}${item.metro ? ` · 🚇 ${escapeHtml(item.metro)}` : ''}`,
        `📐 ${item.area_sqm} м² · 🚪 ${item.rooms} кімн.${item.floor_info ? ` · ${escapeHtml(item.floor_info)}` : ''}`,
        `📷 Фото: ${item.photos.length}`,
      ].join('\n');
      const statusBtn = item.active ? '⚪️ Пауза' : '🟢 Активувати';
      const statusTarget: ListingStatus = item.active ? 'paused' : 'active';
      const dealDoneLabel = item.deal_type === 'rent' ? '🔑 Здано' : '🏷 Продано';
      const dealDoneStatus: ListingStatus = item.deal_type === 'rent' ? 'rented' : 'sold';
      const keyboard = new InlineKeyboard()
        .text(statusBtn, `adm:item_st:${item.id}:${statusTarget}:${backPage}`)
        .text(dealDoneLabel, `adm:item_st:${item.id}:${dealDoneStatus}:${backPage}`).row()
        .text('🗑 Видалити', `adm:item_del:${item.id}:${backPage}`)
        .text('← До об’єктів', `adm:items:${backPage}`);
      await safeEditOrReply(ctx, text, { parse_mode: 'HTML', reply_markup: keyboard }, { edit });
    },
  };
}

export type AdminViews = ReturnType<typeof createAdminViews>;
