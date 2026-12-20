import { InlineKeyboard } from 'grammy';
import type { Bot, Context } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { ALL_MENU_LABELS } from '../../shared/menu-labels.ts';
import { notifyAdmins } from '../../shared/notifications.ts';
import { normalizePhone } from '../../shared/phone.ts';
import { safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import { formatPriceUsd } from '../../shared/time.ts';
import type { AiSearchParser, AppConfig, WaitUntilFn } from '../../shared/types.ts';
import { createAiRateLimiter } from '../ai/rate-limiter.ts';
import type { CarouselRenderer } from './carousel.ts';
import { formatFilterSummary, mainMenuKeyboard, phoneKeyboard } from './keyboards.ts';
import type { ListingRepository } from './repository.ts';

const VIEWING_SLOTS: Readonly<Record<string, string>> = Object.freeze({
  morning: '🌅 Ранок (9:00–12:00)',
  day: '☀️ День (12:00–17:00)',
  evening: '🌆 Вечір (17:00–20:00)',
  any: '🕒 Будь-який час',
});

function viewingSlotKeyboard(listingId: number): InlineKeyboard {
  return new InlineKeyboard()
    .text('🌅 Ранок', `lst:lead_slot:${listingId}:morning`)
    .text('☀️ День', `lst:lead_slot:${listingId}:day`).row()
    .text('🌆 Вечір', `lst:lead_slot:${listingId}:evening`)
    .text('🕒 Будь-який', `lst:lead_slot:${listingId}:any`).row()
    .text('❌ Скасувати', 'lst:lead_cancel');
}

export interface LeadHandlerDeps {
  listingRepository: ListingRepository; aiParser: AiSearchParser; config: AppConfig;
  waitUntil?: WaitUntilFn; renderCarousel: CarouselRenderer;
}

export function registerLeadAndConciergeHandlers(
  bot: Bot,
  { listingRepository, aiParser, config, waitUntil, renderCarousel }: LeadHandlerDeps,
): void {
  const aiRateLimiter = createAiRateLimiter(5_000);

  async function finalizeLead(
    ctx: Context, listingId: number, name: string, phone: string, preferredTime: string | null = null,
  ): Promise<void> {
    if (!ctx.from) return;
    const listing = await listingRepository.findById(listingId);
    if (!listing) {
      await ctx.reply('Об’єкт більше недоступний.', { reply_markup: mainMenuKeyboard() });
      return;
    }

    const leadId = await listingRepository.createLead({
      telegramId: ctx.from.id, listingId: listing.id, clientName: name, clientPhone: phone, preferredTime,
    });
    await listingRepository.saveUserContact(ctx.from.id, name, phone);
    await listingRepository.saveSession(ctx.from.id, { step: null, pendingListingId: null });

    const timeLine = preferredTime ? `\n🕒 Зручний час: ${escapeHtml(preferredTime)}` : '';
    await ctx.reply(
      `✅ <b>Заявку #${leadId} на перегляд прийнято!</b>\n\n🏠 ${escapeHtml(listing.title)}\n💰 ${escapeHtml(formatPriceUsd(listing.price_usd, listing.deal_type))}\n👤 ${escapeHtml(name)} · ${escapeHtml(phone)}${timeLine}\n\nНаш рієлтор зв’яжеться з вами найближчим часом.`,
      { parse_mode: 'HTML', reply_markup: mainMenuKeyboard() },
    );

    const userTag = ctx.from.username ? `@${escapeHtml(ctx.from.username)}` : `<code>${ctx.from.id}</code>`;
    await notifyAdmins(
      ctx.api,
      config.adminIds,
      `🔥 <b>Нова заявка на перегляд #${leadId}</b>\n🏠 #${listing.id} · ${escapeHtml(listing.title)} (${escapeHtml(formatPriceUsd(listing.price_usd, listing.deal_type))})\n👤 ${escapeHtml(name)} (${userTag})\n📱 ${escapeHtml(phone)}${timeLine}`,
      { waitUntil, parseMode: 'HTML', replyMarkup: new InlineKeyboard().text('📋 Відкрити в /admin', `adm:lead:${leadId}:0`) },
    );
  }

  bot.callbackQuery(/^lst:lead:(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    await listingRepository.saveUser(ctx.from);
    const listingId = Number(ctx.match[1]);
    const listing = await listingRepository.findById(listingId);
    if (!listing) {
      await ctx.reply('Об’єкт більше недоступний.', { reply_markup: mainMenuKeyboard() });
      return;
    }
    const user = await listingRepository.findUser(ctx.from.id);
    if (user?.first_name && user?.phone) {
      await listingRepository.saveSession(ctx.from.id, { step: 'lead_slot', pendingListingId: listingId });
      await ctx.reply(
        `📅 <b>Підтвердження заявки</b>\n🏠 ${escapeHtml(listing.title)}\n👤 ${escapeHtml(user.first_name)} · ${escapeHtml(user.phone)}\n\nОберіть зручний час для перегляду:`,
        { parse_mode: 'HTML', reply_markup: viewingSlotKeyboard(listingId) },
      );
      return;
    }
    await listingRepository.saveSession(ctx.from.id, {
      step: user?.first_name ? 'lead_phone' : 'lead_name',
      pendingListingId: listingId,
    });
    if (!user?.first_name) {
      await ctx.reply('📅 Для запису на перегляд введіть ваше ім’я:');
      return;
    }
    await ctx.reply('📱 Надішліть ваш номер телефону або поділіться контактом:', { reply_markup: phoneKeyboard() });
  });

  bot.callbackQuery(/^lst:lead_slot:(\d+):(morning|day|evening|any)$/, async (ctx) => {
    const listingId = Number(ctx.match[1]);
    const slotLabel = VIEWING_SLOTS[ctx.match[2]] ?? VIEWING_SLOTS.any;
    const session = await listingRepository.getSession(ctx.from.id);
    if (session.step !== 'lead_slot' || session.pending_listing_id !== listingId) {
      return safeAnswerCallback(ctx, { text: 'Заявка вже оброблена або скасована.' });
    }
    await safeAnswerCallback(ctx, { text: 'Надсилаємо заявку ✅' });
    const user = await listingRepository.findUser(ctx.from.id);
    if (!user?.phone) {
      await ctx.reply('Введіть ваш номер телефону для завершення заявки:', { reply_markup: phoneKeyboard() });
      return;
    }
    await finalizeLead(ctx, listingId, user.first_name || ctx.from.first_name || 'Клієнт', user.phone, slotLabel);
  });

  bot.callbackQuery('lst:lead_cancel', async (ctx) => {
    await listingRepository.saveSession(ctx.from.id, { step: null, pendingListingId: null });
    await safeAnswerCallback(ctx, { text: 'Скасовано' });
    await safeEditOrReply(ctx, 'Заявку скасовано.');
  });

  bot.on('message:contact', async (ctx, next) => {
    const session = await listingRepository.getSession(ctx.from.id);
    if (session.step !== 'lead_phone' || !session.pending_listing_id) return next();
    const phone = normalizePhone(ctx.message.contact.phone_number);
    if (!phone) {
      await ctx.reply('Не вдалося розпізнати номер. Введіть у форматі +380XXXXXXXXX.');
      return;
    }
    const user = await listingRepository.findUser(ctx.from.id);
    const name = user?.first_name || ctx.from.first_name || 'Клієнт';
    await listingRepository.saveUserContact(ctx.from.id, name, phone);
    await listingRepository.saveSession(ctx.from.id, { step: 'lead_slot' });
    await ctx.reply('🕒 Оберіть зручний час для перегляду:', { reply_markup: viewingSlotKeyboard(session.pending_listing_id) });
  });

  bot.on('message:text', async (ctx, next) => {
    if (ALL_MENU_LABELS.includes(ctx.message.text) || ctx.message.text.startsWith('/')) return next();

    const session = await listingRepository.getSession(ctx.from.id);
    if (session.step === 'lead_name' && session.pending_listing_id) {
      const name = ctx.message.text.trim().slice(0, 80);
      if (name.length < 2) {
        await ctx.reply('Введіть ім’я щонайменше з 2 символів.');
        return;
      }
      await listingRepository.saveUserContact(ctx.from.id, name, null);
      await listingRepository.saveSession(ctx.from.id, { step: 'lead_phone' });
      await ctx.reply('📱 Тепер надішліть номер телефону або поділіться контактом:', { reply_markup: phoneKeyboard() });
      return;
    }

    if (session.step === 'lead_phone' && session.pending_listing_id) {
      const phone = normalizePhone(ctx.message.text);
      if (!phone) {
        await ctx.reply('Не вдалося розпізнати номер. Введіть, наприклад, 0671234567 або +380671234567.');
        return;
      }
      const user = await listingRepository.findUser(ctx.from.id);
      await listingRepository.saveUserContact(ctx.from.id, user?.first_name || ctx.from.first_name || 'Клієнт', phone);
      await listingRepository.saveSession(ctx.from.id, { step: 'lead_slot' });
      await ctx.reply('🕒 Оберіть зручний час для перегляду:', { reply_markup: viewingSlotKeyboard(session.pending_listing_id) });
      return;
    }

    const rate = aiRateLimiter.checkAndMark(ctx.from.id);
    if (!rate.allowed) {
      await ctx.reply(`⏳ Зачекайте ${rate.retryAfterSec} сек. перед наступним ШІ-запитом.`);
      return;
    }

    await listingRepository.saveUser(ctx.from);
    await ctx.replyWithChatAction('typing').catch(() => {});
    const [allListings, districts] = await Promise.all([
      listingRepository.searchListings({}),
      listingRepository.listDistricts(),
    ]);
    const aiResult = await aiParser.recommendListings(ctx.message.text.trim(), allListings, districts);
    if (aiResult.reply) {
      await listingRepository.saveSession(ctx.from.id, { step: null, filter: { ...aiResult.filter, aiMatchedIds: aiResult.matchedIds } });
      await ctx.reply(`🤖 ${escapeHtml(aiResult.reply)}`, { parse_mode: 'HTML' });
      if (aiResult.matchedIds?.length) await renderCarousel(ctx, { mode: 'ai', index: 0, photoIndex: 0, edit: false });
      else await ctx.reply('Хочете підписатися на цей запит?', { reply_markup: new InlineKeyboard().text('🔔 Підписатися', 'lst:alert_save').text('🏠 Усі об’єкти', 'lst:nav:all:0:0') });
      return;
    }
    await listingRepository.saveSession(ctx.from.id, { step: null, filter: aiResult.filter });
    await ctx.reply(`🤖 <b>Розпізнаний фільтр:</b> ${escapeHtml(formatFilterSummary(aiResult.filter))}`, { parse_mode: 'HTML' });
    await renderCarousel(ctx, { mode: 'search', index: 0, photoIndex: 0, edit: false });
  });
}
