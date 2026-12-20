import { InlineKeyboard } from 'grammy';
import type { Bot, Context } from 'grammy';
import { ALL_MENU_LABELS } from '../../shared/menu-labels.ts';
import { safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { AdminDraft, AiSearchParser, DealType, PropertyType, WaitUntilFn } from '../../shared/types.ts';
import { formatListingCaption } from '../listings/keyboards.ts';
import type { ListingRepository } from '../listings/repository.ts';
import { isValidHttpsPhotoUrl, parseAdminParams } from './helpers.ts';
import type { AdminRepository } from './repository.ts';
import { mainAdminKeyboard } from './views.ts';
import type { AdminViews } from './views.ts';
import {
  draftSummary,
  wizardDealKeyboard,
  wizardFlagsKeyboard,
  wizardPhotosKeyboard,
  wizardPropertyTypeKeyboard,
} from './wizard-keyboards.ts';

export interface AdminWizardDeps {
  adminRepository: AdminRepository;
  listingRepository: ListingRepository;
  aiParser: AiSearchParser;
  views: AdminViews;
  isAdmin: (ctx: Context) => boolean;
  waitUntil?: WaitUntilFn;
}

export function registerAdminWizardHandlers(
  bot: Bot,
  { adminRepository, listingRepository, aiParser, views, isAdmin }: AdminWizardDeps,
): void {
  async function publishNewListing(ctx: Context, draft: AdminDraft): Promise<void> {
    if (!ctx.from) return;
    const claimed = await listingRepository.claimSessionStep(ctx.from.id, 'adm_photos', 'adm_publishing');
    if (!claimed) return;

    const id = await adminRepository.createListing(draft);
    await listingRepository.saveSession(ctx.from.id, { step: null, adminDraft: null });
    const created = await adminRepository.findListingById(id);
    if (!created) return;

    const subscriberIds = await listingRepository.findMatchingSubscribers(created);
    const caption = formatListingCaption(created, { prefix: '🔔 <b>Новий об’єкт за вашим фільтром!</b>\n\n' });
    const markup = new InlineKeyboard()
      .text('📅 Записатися на перегляд', `lst:lead:${created.id}`)
      .text(`📷 Усі ${created.photos.length} фото`, `lst:album:${created.id}`);

    const results = await Promise.allSettled(
      subscriberIds.map((subscriberId) => (
        created.photos.length
          ? ctx.api.sendPhoto(subscriberId, created.photos[0], { caption, parse_mode: 'HTML', reply_markup: markup })
          : ctx.api.sendMessage(subscriberId, caption, { parse_mode: 'HTML', reply_markup: markup })
      )),
    );
    const sentCount = results.filter((r) => r.status === 'fulfilled').length;

    await ctx.reply(
      `✅ Об’єкт <b>#${id}</b> опубліковано (${created.photos.length} фото)!\n🔔 Доставлено сповіщень: <b>${sentCount}</b> з ${subscriberIds.length}.`,
      { parse_mode: 'HTML', reply_markup: mainAdminKeyboard() },
    );
  }

  bot.callbackQuery('adm:add_start', async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await listingRepository.saveSession(ctx.from.id, { step: 'adm_deal', adminDraft: { photos: [] } });
    await safeEditOrReply(ctx, '➕ <b>Новий об’єкт</b>\n\nОберіть тип угоди або вставте готовий текст для ШІ:', {
      parse_mode: 'HTML',
      reply_markup: wizardDealKeyboard(),
    }, { edit: true });
  });

  bot.callbackQuery('adm:add_ai', async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await listingRepository.saveSession(ctx.from.id, { step: 'adm_ai_paste', adminDraft: { photos: [] } });
    await safeEditOrReply(ctx, '✨ Вставте текст оголошення одним повідомленням — ШІ автоматично заповнить чернетку:', {
      reply_markup: new InlineKeyboard().text('❌ Скасувати', 'adm:overview'),
    }, { edit: true });
  });

  bot.callbackQuery(/^adm:add_deal:(rent|buy)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    await listingRepository.saveSession(ctx.from.id, {
      step: 'adm_type',
      adminDraft: { dealType: ctx.match[1] as DealType, city: 'Київ', photos: [] },
    });
    await safeEditOrReply(ctx, '➕ Оберіть тип нерухомості:', { reply_markup: wizardPropertyTypeKeyboard() }, { edit: true });
  });

  bot.callbackQuery(/^adm:add_type:(apartment|house)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    const draft: AdminDraft = { ...(session.admin_draft || { photos: [] }), propertyType: ctx.match[1] as PropertyType };
    await listingRepository.saveSession(ctx.from.id, { step: 'adm_title', adminDraft: draft });
    await safeEditOrReply(ctx, '➕ Введіть заголовок об’єкта (наприклад: <i>Світла 2к біля метро Позняки</i>):', {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text('❌ Скасувати', 'adm:overview'),
    }, { edit: true });
  });

  bot.callbackQuery(/^adm:flag:(nearMetro|hasGenerator|petsAllowed|done)$/, async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    const draft: AdminDraft = { ...(session.admin_draft || { photos: [] }) };
    if (ctx.match[1] === 'done') {
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_desc', adminDraft: draft });
      await safeEditOrReply(ctx, '➕ Введіть короткий опис об’єкта:', { reply_markup: new InlineKeyboard().text('❌ Скасувати', 'adm:overview') }, { edit: true });
      return;
    }
    const key = ctx.match[1] as 'nearMetro' | 'hasGenerator' | 'petsAllowed';
    draft[key] = !draft[key];
    await listingRepository.saveSession(ctx.from.id, { step: 'adm_flags', adminDraft: draft });
    await safeEditOrReply(ctx, '➕ Позначте особливості об’єкта:', { reply_markup: wizardFlagsKeyboard(draft) }, { edit: true });
  });

  bot.callbackQuery('adm:add_publish', async (ctx) => {
    if (!isAdmin(ctx)) return safeAnswerCallback(ctx, { text: 'Немає доступу.' });
    const session = await listingRepository.getSession(ctx.from.id);
    if (session.step !== 'adm_photos' || !session.admin_draft?.title || !session.admin_draft?.district || !session.admin_draft?.priceUsd) {
      await safeAnswerCallback(ctx, { text: 'Чернетка вже опублікована або неповна.' });
      await views.renderOverview(ctx, true);
      return;
    }
    await safeAnswerCallback(ctx, { text: 'Публікуємо об’єкт…' });
    await publishNewListing(ctx, session.admin_draft);
  });

  bot.on(['message:text', 'message:photo'], async (ctx, next) => {
    if (!isAdmin(ctx)) return next();
    if (ctx.message.text && (ALL_MENU_LABELS.includes(ctx.message.text) || ctx.message.text.startsWith('/'))) return next();
    const session = await listingRepository.getSession(ctx.from.id);
    if (!session.step || !session.step.startsWith('adm_')) return next();
    const draft: AdminDraft = session.admin_draft || { photos: [] };

    if (session.step === 'adm_ai_paste' && ctx.message.text) {
      const districts = await listingRepository.listDistricts();
      const parsed = await aiParser.parseListingDraftFromText(ctx.message.text.trim(), districts);
      if (!parsed || !parsed.district || !parsed.priceUsd || !parsed.areaSqm) {
        await ctx.reply('Не вдалося визначити район/площу/ціну. Додайте їх або створіть об’єкт покроково.');
        return;
      }
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_photos', adminDraft: { ...parsed, photos: [] } });
      await ctx.reply(`✨ <b>Чернетка готова!</b>\n\n${draftSummary(parsed)}\n\nНадішліть фото (https:// або файл) або опублікуйте:`, {
        parse_mode: 'HTML', reply_markup: wizardPhotosKeyboard(0),
      });
      return;
    }
    if (session.step === 'adm_title' && ctx.message.text) {
      draft.title = ctx.message.text.trim().slice(0, 120);
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_params', adminDraft: draft });
      await ctx.reply('➕ Введіть параметри через кому:\n<code>Район, кімнат, площа м², ціна $</code>\nНаприклад: <code>Поділ, 2, 65, 800</code>', { parse_mode: 'HTML' });
      return;
    }
    if (session.step === 'adm_params' && ctx.message.text) {
      const parsed = parseAdminParams(ctx.message.text);
      if (!parsed) {
        await ctx.reply('Невірний формат. Потрібно: кімнат ≥ 0 (ціле), площа > 0, ціна > 0 (ціле).\nПриклад: <code>Поділ, 2, 65, 800</code>', { parse_mode: 'HTML' });
        return;
      }
      Object.assign(draft, parsed);
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_details', adminDraft: draft });
      await ctx.reply('➕ Додатково через кому (або <code>-</code> щоб пропустити):\n<code>Місто, поверх, метро</code>\nПриклад: <code>Київ, 7/12, Контрактова</code>', { parse_mode: 'HTML' });
      return;
    }
    if (session.step === 'adm_details' && ctx.message.text) {
      if (ctx.message.text.trim() !== '-') {
        const [city, floorInfo, metro] = ctx.message.text.split(',').map((s) => s.trim());
        if (city) draft.city = city.slice(0, 60);
        if (floorInfo) draft.floorInfo = floorInfo.slice(0, 40);
        if (metro) draft.metro = metro.slice(0, 60);
      }
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_flags', adminDraft: draft });
      await ctx.reply('➕ Позначте особливості об’єкта:', { reply_markup: wizardFlagsKeyboard(draft) });
      return;
    }
    if (session.step === 'adm_desc' && ctx.message.text) {
      draft.description = ctx.message.text.trim().slice(0, 800);
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_photos', adminDraft: draft });
      await ctx.reply(`➕ Надішліть 1–10 фото (файл або <code>https://</code> URL) або опублікуйте:\n\n${draftSummary(draft)}`, {
        parse_mode: 'HTML', reply_markup: wizardPhotosKeyboard(draft.photos.length),
      });
      return;
    }
    if (session.step === 'adm_photos') {
      if (ctx.message.photo) draft.photos = [...(draft.photos || []), ctx.message.photo[ctx.message.photo.length - 1].file_id].slice(0, 10);
      else if (ctx.message.text && isValidHttpsPhotoUrl(ctx.message.text)) draft.photos = [...(draft.photos || []), ctx.message.text.trim()].slice(0, 10);
      else {
        await ctx.reply('Надішліть фото або коректне https:// посилання на зображення.');
        return;
      }
      await listingRepository.saveSession(ctx.from.id, { step: 'adm_photos', adminDraft: draft });
      await ctx.reply(`📷 Додано фото (${draft.photos.length}). Надішліть ще або опублікуйте:`, { reply_markup: wizardPhotosKeyboard(draft.photos.length) });
    }
  });
}
