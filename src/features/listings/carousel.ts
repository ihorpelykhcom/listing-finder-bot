import { InlineKeyboard } from 'grammy';
import type { Bot, Context } from 'grammy';
import type { InputMediaPhoto } from 'grammy/types';
import { escapeHtml } from '../../shared/html.ts';
import { safeAnswerCallback, safeEditOrReply, safeEditPhotoOrSend } from '../../shared/telegram.ts';
import type { CarouselMode, Listing, SortOption } from '../../shared/types.ts';
import { formatComparisonMessage } from './compare.ts';
import {
  formatFilterSummary,
  formatListingCaption,
  listingCardKeyboard,
  mainMenuKeyboard,
  SORT_LABELS,
} from './keyboards.ts';
import type { ListingRepository } from './repository.ts';

export interface RenderCarouselParams {
  mode: CarouselMode;
  index?: number;
  photoIndex?: number;
  edit?: boolean;
}

async function replacePhotoWithText(ctx: Context, text: string, options: Parameters<typeof safeEditOrReply>[2], edit: boolean) {
  if (edit && ctx.callbackQuery?.message && 'photo' in ctx.callbackQuery.message && ctx.callbackQuery.message.photo) {
    await ctx.deleteMessage().catch(() => {});
    return ctx.reply(text, options);
  }
  return safeEditOrReply(ctx, text, options, { edit });
}

export function createCarouselRenderer(listingRepository: ListingRepository) {
  async function loadListForMode(telegramId: number | string, mode: CarouselMode): Promise<{ items: Listing[]; sort: SortOption }> {
    const session = await listingRepository.getSession(telegramId);
    const sort: SortOption = session.filter?.sort ?? 'price_asc';
    if (mode === 'fav') return { items: await listingRepository.listFavorites(telegramId), sort };
    if (mode === 'all') return { items: await listingRepository.searchListings({}, { sort }), sort };
    if (mode === 'ai' && Array.isArray(session.filter?.aiMatchedIds)) {
      const all = await listingRepository.searchListings({}, { sort });
      const byId = new Map(all.map((item) => [item.id, item]));
      const items = session.filter.aiMatchedIds
        .map((id) => byId.get(id))
        .filter((item): item is Listing => Boolean(item));
      return { items, sort };
    }
    return { items: await listingRepository.searchListings(session.filter || {}, { sort }), sort };
  }

  return async function renderCarousel(
    ctx: Context,
    { mode, index = 0, photoIndex = 0, edit = false }: RenderCarouselParams,
  ): Promise<void> {
    if (!ctx.from) return;
    const { items, sort } = await loadListForMode(ctx.from.id, mode);
    if (!items.length) {
      if (mode === 'fav') {
        await replacePhotoWithText(
          ctx,
          '❤️ Список обраного поки порожній. Додайте вподобані об’єкти кнопкою «❤️ В обране».',
          { reply_markup: edit ? undefined : mainMenuKeyboard() },
          edit,
        );
        return;
      }
      const session = await listingRepository.getSession(ctx.from.id);
      await replacePhotoWithText(
        ctx,
        `На жаль, за фільтром <b>${escapeHtml(formatFilterSummary(session.filter))}</b> зараз немає вільних об’єктів.\n\nПідпишіться на цей фільтр — бот миттєво надішле вам сповіщення, щойно з’явиться відповідний варіант!`,
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard()
            .text('🔔 Підписатися на фільтр', 'lst:alert_save').row()
            .text('🔍 Змінити фільтр', 'flt:start')
            .text('🏠 Усі об’єкти', 'lst:nav:all:0:0'),
        },
        edit,
      );
      return;
    }

    const safeIndex = Math.min(Math.max(0, index), items.length - 1);
    const listing = items[safeIndex];
    const photos = listing.photos;
    const safePhoto = photos.length ? Math.min(Math.max(0, photoIndex), photos.length - 1) : 0;
    const isFav = await listingRepository.isFavorite(ctx.from.id, listing.id);
    const caption = formatListingCaption(listing);
    const keyboard = listingCardKeyboard({
      listing,
      mode,
      index: safeIndex,
      total: items.length,
      photoIndex: safePhoto,
      isFav,
      sort,
    });

    if (photos.length) {
      await safeEditPhotoOrSend(ctx, photos[safePhoto], caption, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      }, { edit });
    } else {
      await safeEditOrReply(ctx, caption, { parse_mode: 'HTML', reply_markup: keyboard }, { edit });
    }
  };
}

export type CarouselRenderer = ReturnType<typeof createCarouselRenderer>;

export function registerCarouselHandlers(
  bot: Bot,
  listingRepository: ListingRepository,
  renderCarousel: CarouselRenderer,
): void {
  bot.callbackQuery('lst:noop', (ctx) => safeAnswerCallback(ctx));

  bot.callbackQuery(/^lst:nav:(search|all|fav|ai):(\d+):(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx);
    await renderCarousel(ctx, {
      mode: ctx.match[1] as CarouselMode,
      index: Number(ctx.match[2]),
      photoIndex: Number(ctx.match[3]),
      edit: true,
    });
  });

  bot.callbackQuery(/^lst:sort:(search|all|ai):(newest|price_asc|price_desc|area_desc)$/, async (ctx) => {
    const mode = ctx.match[1] as CarouselMode;
    const sort = ctx.match[2] as SortOption;
    const session = await listingRepository.getSession(ctx.from.id);
    await listingRepository.saveSession(ctx.from.id, { filter: { ...session.filter, sort } });
    await safeAnswerCallback(ctx, { text: `Сортування: ${SORT_LABELS[sort]}` });
    await renderCarousel(ctx, { mode, index: 0, photoIndex: 0, edit: true });
  });

  bot.callbackQuery('lst:compare', async (ctx) => {
    await safeAnswerCallback(ctx);
    const favorites = await listingRepository.listFavorites(ctx.from.id);
    if (favorites.length < 2) {
      await ctx.reply('Додайте щонайменше 2 об’єкти в обране для порівняння.');
      return;
    }
    await ctx.reply(formatComparisonMessage(favorites), {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard().text('❤️ До обраного', 'lst:nav:fav:0:0'),
    });
  });

  bot.callbackQuery(/^lst:album:(\d+)$/, async (ctx) => {
    await safeAnswerCallback(ctx, { text: 'Надсилаю всі фото альбомом 📷' });
    const listing = await listingRepository.findById(Number(ctx.match[1]));
    if (!listing || !listing.photos.length) {
      await ctx.reply('Фото для цього об’єкта не знайдено.');
      return;
    }
    const media: InputMediaPhoto[] = listing.photos.slice(0, 10).map((url, idx) => ({
      type: 'photo',
      media: url,
      ...(idx === 0
        ? { caption: `📷 <b>${escapeHtml(listing.title)}</b> (${listing.photos.length} фото)`, parse_mode: 'HTML' as const }
        : {}),
    }));
    await ctx.replyWithMediaGroup(media);
  });

  bot.callbackQuery(/^lst:fav:(search|all|fav|ai):(\d+):(\d+):(\d+)$/, async (ctx) => {
    await listingRepository.saveUser(ctx.from);
    const added = await listingRepository.toggleFavorite(ctx.from.id, Number(ctx.match[4]));
    await safeAnswerCallback(ctx, { text: added ? '❤️ Додано в обране' : '💔 Прибрано з обраного' });
    await renderCarousel(ctx, {
      mode: ctx.match[1] as CarouselMode,
      index: Number(ctx.match[2]),
      photoIndex: Number(ctx.match[3]),
      edit: true,
    });
  });
}
