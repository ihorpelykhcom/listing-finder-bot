import type { Bot, Context } from 'grammy';
import { safeAnswerCallback, safeEditOrReply } from '../../shared/telegram.ts';
import type { DealType } from '../../shared/types.ts';
import type { CarouselRenderer } from './carousel.ts';
import {
  budgetKeyboard,
  dealTypeKeyboard,
  districtKeyboard,
  roomsKeyboard,
  tagsKeyboard,
} from './keyboards.ts';
import type { ListingRepository } from './repository.ts';

type FilterTagKey = 'nearMetro' | 'hasGenerator' | 'petsAllowed';

export async function showFilterStart(
  ctx: Context,
  listingRepository: ListingRepository,
  { edit = false }: { edit?: boolean } = {},
): Promise<void> {
  if (!ctx.from) return;
  await listingRepository.saveSession(ctx.from.id, { step: null, filter: {} });
  await safeEditOrReply(
    ctx,
    '🔍 <b>Підбір нерухомості</b>\n\nОберіть тип угоди кнопками або просто напишіть запит у чат (наприклад: <i>«2к на Подолі до $800 з тваринами»</i>):',
    { parse_mode: 'HTML', reply_markup: dealTypeKeyboard() },
    { edit },
  );
}

export function registerFilterHandlers(
  bot: Bot,
  listingRepository: ListingRepository,
  renderCarousel: CarouselRenderer,
): void {
  bot.callbackQuery('flt:start', async (ctx) => {
    await safeAnswerCallback(ctx);
    await showFilterStart(ctx, listingRepository, { edit: true });
  });

  bot.callbackQuery(/^flt:deal:(rent|buy|any)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const dealType: DealType | null = ctx.match[1] === 'any' ? null : (ctx.match[1] as DealType);
    await listingRepository.saveSession(ctx.from.id, { filter: { dealType } });
    const districts = await listingRepository.listDistricts();
    await safeEditOrReply(ctx, '📍 <b>Оберіть район:</b>', {
      parse_mode: 'HTML',
      reply_markup: districtKeyboard(districts),
    }, { edit: true });
  });

  bot.callbackQuery('flt:step:district', async (ctx) => {
    await safeAnswerCallback(ctx);
    const districts = await listingRepository.listDistricts();
    await safeEditOrReply(ctx, '📍 <b>Оберіть район:</b>', {
      parse_mode: 'HTML',
      reply_markup: districtKeyboard(districts),
    }, { edit: true });
  });

  bot.callbackQuery(/^flt:dist:(\d+|any)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    let district: string | null = null;
    if (ctx.match[1] !== 'any') {
      const districts = await listingRepository.listDistricts();
      const idx = Number(ctx.match[1]);
      district = Number.isInteger(idx) && idx >= 0 && idx < districts.length ? districts[idx] : null;
    }
    await listingRepository.saveSession(ctx.from.id, { filter: { ...session.filter, district } });
    await safeEditOrReply(ctx, '🚪 <b>Скільки кімнат?</b>', {
      parse_mode: 'HTML',
      reply_markup: roomsKeyboard(),
    }, { edit: true });
  });

  bot.callbackQuery('flt:step:rooms', async (ctx) => {
    await safeAnswerCallback(ctx);
    await safeEditOrReply(ctx, '🚪 <b>Скільки кімнат?</b>', {
      parse_mode: 'HTML',
      reply_markup: roomsKeyboard(),
    }, { edit: true });
  });

  bot.callbackQuery(/^flt:rooms:(1|2|3|any)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    const rooms = ctx.match[1] === 'any' ? null : Number(ctx.match[1]);
    const nextFilter = { ...session.filter, rooms };
    await listingRepository.saveSession(ctx.from.id, { filter: nextFilter });
    await safeEditOrReply(ctx, '💰 <b>Оберіть максимальний бюджет:</b>', {
      parse_mode: 'HTML',
      reply_markup: budgetKeyboard(nextFilter.dealType),
    }, { edit: true });
  });

  bot.callbackQuery('flt:step:budget', async (ctx) => {
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    await safeEditOrReply(ctx, '💰 <b>Оберіть максимальний бюджет:</b>', {
      parse_mode: 'HTML',
      reply_markup: budgetKeyboard(session.filter?.dealType),
    }, { edit: true });
  });

  bot.callbackQuery(/^flt:budget:(\d+|any)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const session = await listingRepository.getSession(ctx.from.id);
    const maxPriceUsd = ctx.match[1] === 'any' ? null : Number(ctx.match[1]);
    const nextFilter = { ...session.filter, maxPriceUsd };
    await listingRepository.saveSession(ctx.from.id, { filter: nextFilter });
    await safeEditOrReply(ctx, '✨ <b>Додаткові побажання</b> (можна обрати кілька):', {
      parse_mode: 'HTML',
      reply_markup: tagsKeyboard(nextFilter),
    }, { edit: true });
  });

  bot.callbackQuery(/^flt:tag:(nearMetro|hasGenerator|petsAllowed)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    const key = ctx.match[1] as FilterTagKey;
    const session = await listingRepository.getSession(ctx.from.id);
    const nextFilter = { ...session.filter, [key]: !session.filter?.[key] };
    await listingRepository.saveSession(ctx.from.id, { filter: nextFilter });
    await safeEditOrReply(ctx, '✨ <b>Додаткові побажання</b> (можна обрати кілька):', {
      parse_mode: 'HTML',
      reply_markup: tagsKeyboard(nextFilter),
    }, { edit: true });
  });

  bot.callbackQuery('flt:run', async (ctx) => {
    await safeAnswerCallback(ctx);
    await renderCarousel(ctx, { mode: 'search', index: 0, photoIndex: 0, edit: false });
  });
}
