import { Bot } from 'grammy';
import { createAiSearchParser } from '../features/ai/parser.ts';
import { registerAdminHandlers } from '../features/admin/handlers.ts';
import { createAdminRepository } from '../features/admin/repository.ts';
import { registerListingHandlers } from '../features/listings/handlers.ts';
import { mainMenuKeyboard } from '../features/listings/keyboards.ts';
import { createListingRepository } from '../features/listings/repository.ts';
import { safeAnswerCallback } from '../shared/telegram.ts';
import type { AppConfig, WaitUntilFn } from '../shared/types.ts';

export interface CreateBotOptions {
  botInfo?: Bot['botInfo'] | null;
  waitUntil?: WaitUntilFn;
}

export function createBot(config: AppConfig, { botInfo, waitUntil }: CreateBotOptions = {}): Bot {
  const bot = new Bot(config.botToken, botInfo ? { botInfo } : undefined);
  const listingRepository = createListingRepository(config.db);
  const adminRepository = createAdminRepository(config.db);
  const aiParser = createAiSearchParser(config);

  registerAdminHandlers(bot, { adminRepository, listingRepository, aiParser, config, waitUntil });
  registerListingHandlers(bot, { listingRepository, aiParser, config, waitUntil });

  bot.catch(async (error) => {
    console.error(JSON.stringify({
      event: 'telegram_update_failed',
      updateId: error.ctx?.update?.update_id,
      error: String(error.error),
    }));
    const ctx = error.ctx;
    if (!ctx) return;
    await safeAnswerCallback(ctx, { text: 'Сталася помилка. Спробуйте ще раз.' });
    try {
      await ctx.reply('Вибачте, сталася тимчасова помилка. Спробуйте ще раз або натисніть /start.', {
        reply_markup: mainMenuKeyboard(),
      });
    } catch {
    }
  });

  return bot;
}
