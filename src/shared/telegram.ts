import type { Context, InlineKeyboard, Keyboard } from 'grammy';
import type { ParseMode } from 'grammy/types';

function getErrorDescription(error: unknown): string {
  if (error && typeof error === 'object') {
    const err = error as { description?: string; message?: string };
    return err.description || err.message || String(error);
  }
  return String(error);
}

function isMessageNotModifiedError(error: unknown): boolean {
  return getErrorDescription(error).includes('message is not modified');
}

function isMessageNotEditableError(error: unknown): boolean {
  const description = getErrorDescription(error);
  return (
    description.includes("message can't be edited")
    || description.includes('message to edit not found')
    || description.includes('there is no text in the message to edit')
  );
}

export interface ReplyOptions {
  parse_mode?: ParseMode;
  reply_markup?: InlineKeyboard | Keyboard;
}

export interface PhotoReplyOptions {
  parse_mode?: ParseMode;
  reply_markup?: InlineKeyboard;
}

export async function safeEditOrReply(
  ctx: Context,
  text: string,
  options: ReplyOptions = {},
  { edit = true }: { edit?: boolean } = {},
): Promise<unknown> {
  if (edit && ctx.callbackQuery?.message) {
    try {
      return await ctx.editMessageText(text, options as Parameters<Context['editMessageText']>[1]);
    } catch (error) {
      if (isMessageNotModifiedError(error)) return ctx.callbackQuery.message;
      if (!isMessageNotEditableError(error)) throw error;
    }
  }
  return ctx.reply(text, options);
}

export async function safeEditPhotoOrSend(
  ctx: Context,
  photoUrl: string,
  caption: string,
  options: PhotoReplyOptions = {},
  { edit = true }: { edit?: boolean } = {},
): Promise<unknown> {
  if (edit && ctx.callbackQuery?.message && 'photo' in ctx.callbackQuery.message && ctx.callbackQuery.message.photo) {
    try {
      return await ctx.editMessageMedia(
        { type: 'photo', media: photoUrl, caption, parse_mode: options.parse_mode },
        { reply_markup: options.reply_markup },
      );
    } catch (error) {
      if (isMessageNotModifiedError(error)) return ctx.callbackQuery.message;
    }
  }
  return ctx.replyWithPhoto(photoUrl, { caption, ...options });
}

export async function safeAnswerCallback(
  ctx: Context,
  options?: Parameters<Context['answerCallbackQuery']>[0],
): Promise<void> {
  if (!ctx.callbackQuery) return;
  try {
    await ctx.answerCallbackQuery(options);
  } catch {
  }
}
