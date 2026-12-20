import { InlineKeyboard } from 'grammy';
import type { Bot } from 'grammy';
import { escapeHtml } from '../../shared/html.ts';
import { MENU_LABELS } from '../../shared/menu-labels.ts';
import { safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AiSearchParser, AppConfig, WaitUntilFn } from '../../shared/types.ts';
import { createCarouselRenderer, registerCarouselHandlers } from './carousel.ts';
import { registerFilterHandlers, showFilterStart } from './filter-handlers.ts';
import { formatFilterSummary, mainMenuKeyboard } from './keyboards.ts';
import { registerLeadAndConciergeHandlers } from './lead-handlers.ts';
import type { ListingRepository } from './repository.ts';

export interface ListingHandlerDeps {
  listingRepository: ListingRepository;
  aiParser: AiSearchParser;
  config: AppConfig;
  waitUntil?: WaitUntilFn;
}

export function registerListingHandlers(
  bot: Bot,
  { listingRepository, aiParser, config, waitUntil }: ListingHandlerDeps,
): void {
  const renderCarousel = createCarouselRenderer(listingRepository);

  bot.command('start', async (ctx) => {
    if (ctx.from) await listingRepository.saveUser(ctx.from);
    await ctx.reply(
      `👋 Вітаємо у <b>${escapeHtml(config.agencyName)}</b>!\n\nЯ допоможу швидко знайти квартиру чи будинок з реальними фото:\n• Натисніть <b>«🔍 Підібрати житло»</b> для фільтрації кнопками\n• Або просто напишіть текстом, що шукаєте — <b>ШІ сам підбере варіанти</b> (наприклад: <i>«Будинок з генератором і для тварин»</i>).`,
      { parse_mode: 'HTML', reply_markup: mainMenuKeyboard() },
    );
  });

  bot.command('cancel', async (ctx) => {
    if (!ctx.from) return;
    await listingRepository.saveSession(ctx.from.id, {
      step: null,
      pendingListingId: null,
      adminDraft: null,
    });
    await ctx.reply('❌ Поточну дію скасовано.', { reply_markup: mainMenuKeyboard() });
  });

  bot.hears(MENU_LABELS.AI_SEARCH, async (ctx) => {
    await ctx.reply(
      '✨ <b>ШІ-рієлтор готовий допомогти!</b>\n\nНапишіть своїми словами, яке житло ви шукаєте, або попросіть порівняти варіанти. Приклади:\n• <i>«2к на Подолі до $800 з котиком і генератором»</i>\n• <i>«Хочу будинок із каміном або басейном»</i>\n• <i>«Що найдешевше для оренди біля метро?»</i>',
      { parse_mode: 'HTML', reply_markup: mainMenuKeyboard() },
    );
  });

  bot.hears(MENU_LABELS.SEARCH, (ctx) => showFilterStart(ctx, listingRepository, { edit: false }));

  bot.hears(MENU_LABELS.CATALOG, async (ctx) => {
    if (ctx.from) await listingRepository.saveUser(ctx.from);
    await renderCarousel(ctx, { mode: 'all', index: 0, photoIndex: 0, edit: false });
  });

  bot.hears(MENU_LABELS.FAVORITES, async (ctx) => {
    if (ctx.from) await listingRepository.saveUser(ctx.from);
    await renderCarousel(ctx, { mode: 'fav', index: 0, photoIndex: 0, edit: false });
  });

  bot.hears(MENU_LABELS.ALERTS, async (ctx) => {
    if (!ctx.from) return;
    const alerts = await listingRepository.listAlertsForUser(ctx.from.id);
    if (!alerts.length) {
      await ctx.reply(
        '🔔 У вас поки немає підписок на нові об’єкти.\n\nНалаштуйте фільтр у «🔍 Підібрати житло» та натисніть «🔔 Підписатися на фільтр» — бот сповістить вас, щойно з’явиться відповідне житло.',
        { reply_markup: mainMenuKeyboard() },
      );
      return;
    }

    const lines = ['🔔 <b>Ваші активні підписки на підбірки:</b>', ''];
    const keyboard = new InlineKeyboard();
    alerts.forEach((a, i) => {
      const summary = formatFilterSummary({
        dealType: a.deal_type,
        district: a.district,
        rooms: a.rooms,
        maxPriceUsd: a.max_price_usd,
        petsAllowed: Boolean(a.pets_allowed),
        hasGenerator: Boolean(a.has_generator),
        nearMetro: Boolean(a.near_metro),
      });
      lines.push(`<b>${i + 1}.</b> ${escapeHtml(summary)}`);
      keyboard.text(`🗑 Видалити #${i + 1}`, `lst:alert_del:${a.id}`).row();
    });

    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML', reply_markup: keyboard });
  });

  bot.callbackQuery(/^lst:alert_del:(\d+)$/, async (ctx) => {
    await listingRepository.deleteAlert(Number(ctx.match[1]), ctx.from.id);
    await safeAnswerCallback(ctx, { text: 'Підписку видалено ✅' });
    await safeEditOrReply(ctx, 'Підписку видалено. Відкрийте «🔔 Мої підписки», щоб переглянути решту.');
  });

  bot.callbackQuery('lst:alert_save', async (ctx) => {
    await listingRepository.saveUser(ctx.from);
    const session = await listingRepository.getSession(ctx.from.id);
    await listingRepository.saveAlert(ctx.from.id, session.filter || {});
    await safeAnswerCallback(ctx, { text: '🔔 Підписку збережено!' });
    await ctx.reply(
      `🔔 <b>Підписку активовано!</b>\nФільтр: ${escapeHtml(formatFilterSummary(session.filter))}\n\nЩойно в базі з’явиться новий відповідний об’єкт, я одразу надішлю його вам.`,
      { parse_mode: 'HTML', reply_markup: mainMenuKeyboard() },
    );
  });

  registerFilterHandlers(bot, listingRepository, renderCarousel);
  registerCarouselHandlers(bot, listingRepository, renderCarousel);
  registerLeadAndConciergeHandlers(bot, {
    listingRepository,
    aiParser,
    config,
    waitUntil,
    renderCarousel,
  });
}
