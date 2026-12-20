import { InlineKeyboard } from 'grammy';
import type { Bot, Context } from 'grammy';
import { safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AiSearchParser, AppConfig, LeadStatus, ListingStatus, WaitUntilFn } from '../../shared/types.ts';
import type { ListingRepository } from '../listings/repository.ts';
import { LEAD_STATUS, LISTING_STATUS_LABEL } from './helpers.ts';
import type { AdminRepository } from './repository.ts';
import { createAdminViews } from './views.ts';
import { registerAdminWizardHandlers } from './wizard-handlers.ts';

export interface AdminHandlerDeps {
  adminRepository: AdminRepository;
  listingRepository: ListingRepository;
  aiParser: AiSearchParser;
  config: AppConfig;
  waitUntil?: WaitUntilFn;
}

export function registerAdminHandlers(
  bot: Bot,
  { adminRepository, listingRepository, aiParser, config, waitUntil }: AdminHandlerDeps,
): void {
  const isAdmin = (ctx: Context): boolean => config.adminIds.has(String(ctx.from?.id));
  const views = createAdminViews(adminRepository, config);

  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.reply('Команда доступна лише адміністратору.');
      return;
    }
    await views.renderOverview(ctx, false);
  });

  bot.callbackQuery('adm:overview', async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await listingRepository.saveSession(ctx.from.id, { step: null, adminDraft: null });
    await views.renderOverview(ctx, true);
  });

  bot.callbackQuery(/^adm:leads:(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await views.renderLeads(ctx, Number(ctx.match[1]), true);
  });

  bot.callbackQuery(/^adm:lead:(\d+):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await views.renderLeadDetail(ctx, Number(ctx.match[1]), Number(ctx.match[2]), true);
  });

  bot.callbackQuery(/^adm:lead_st:(\d+):(new|in_progress|viewing|closed):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    const status = ctx.match[2] as LeadStatus;
    await adminRepository.updateLeadStatus(Number(ctx.match[1]), status);
    await safeAnswerCallback(ctx, { text: `Статус оновлено: ${LEAD_STATUS[status]}` });
    await views.renderLeadDetail(ctx, Number(ctx.match[1]), Number(ctx.match[3]), true);
  });

  bot.callbackQuery(/^adm:items(?::(\d+))?$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await views.renderItems(ctx, Number(ctx.match[1] ?? 0), true);
  });

  bot.callbackQuery(/^adm:item:(\d+):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await views.renderItemDetail(ctx, Number(ctx.match[1]), Number(ctx.match[2]), true);
  });

  bot.callbackQuery(/^adm:item_st:(\d+):(active|paused|sold|rented):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    const status = ctx.match[2] as ListingStatus;
    await adminRepository.setListingStatus(Number(ctx.match[1]), status);
    await safeAnswerCallback(ctx, { text: `Статус: ${LISTING_STATUS_LABEL[status]}` });
    await views.renderItemDetail(ctx, Number(ctx.match[1]), Number(ctx.match[3]), true);
  });

  bot.callbackQuery(/^adm:item_del:(\d+):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    const id = Number(ctx.match[1]);
    const page = Number(ctx.match[2]);
    await safeEditOrReply(ctx, `⚠️ Видалити об’єкт <b>#${id}</b> разом із пов’язаними заявками?`, {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard()
        .text('🗑 Так, видалити', `adm:item_del_ok:${id}:${page}`)
        .text('← Скасувати', `adm:item:${id}:${page}`),
    }, { edit: true });
  });

  bot.callbackQuery(/^adm:item_del_ok:(\d+):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await adminRepository.deleteListing(Number(ctx.match[1]));
    await safeAnswerCallback(ctx, { text: 'Об’єкт видалено 🗑' });
    await views.renderItems(ctx, Number(ctx.match[2]), true);
  });

  registerAdminWizardHandlers(bot, {
    adminRepository,
    listingRepository,
    aiParser,
    views,
    isAdmin,
    waitUntil,
  });
}
