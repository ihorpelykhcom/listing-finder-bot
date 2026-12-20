import type { ExecutionContext } from '@cloudflare/workers-types';
import { webhookCallback } from 'grammy';
import type { Bot } from 'grammy';
import { createBot } from './create-bot.ts';
import { loadConfig } from '../config/env.ts';
import { constantTimeEqual } from '../shared/crypto.ts';
import type { AppConfig, Env, WaitUntilFn } from '../shared/types.ts';

let cachedBotInfo: Bot['botInfo'] | null = null;
let cachedBotToken: string | null = null;

export async function handleTelegramWebhook(
  request: Request,
  env: Env,
  executionCtx?: ExecutionContext,
): Promise<Response> {
  let config: AppConfig;
  try {
    config = loadConfig(env);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: 'worker_configuration_error', error: message }));
    return new Response('Worker is not configured', { status: 503 });
  }

  const supplied = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
  if (!(await constantTimeEqual(config.webhookSecret, supplied))) {
    return new Response('Unauthorized', { status: 401 });
  }

  const botInfo = cachedBotToken === config.botToken ? cachedBotInfo : null;
  const waitUntil: WaitUntilFn | undefined = typeof executionCtx?.waitUntil === 'function'
    ? (promise) => executionCtx.waitUntil(promise)
    : undefined;

  const bot = createBot(config, { botInfo, waitUntil });
  if (!botInfo) {
    await bot.init();
    cachedBotInfo = bot.botInfo;
    cachedBotToken = config.botToken;
  }

  return webhookCallback(bot, 'cloudflare-mod')(request);
}
