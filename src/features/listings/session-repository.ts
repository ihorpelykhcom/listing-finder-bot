import type { D1Database } from '@cloudflare/workers-types';
import type {
  AdminDraft,
  ListingFilter,
  SessionPatch,
  UserRow,
  UserSession,
} from '../../shared/types.ts';

export const SESSION_TTL_SECONDS = 3600;

interface TelegramUserLike {
  id: number | string;
  username?: string;
  first_name?: string;
}

interface SessionRow {
  telegram_id: string;
  step: string | null;
  filter_json: string;
  pending_listing_id: number | null;
  admin_draft_json: string | null;
  updated_at?: number;
}

export interface CreateLeadInput {
  telegramId: number | string;
  listingId: number;
  clientName: string;
  clientPhone: string;
  preferredTime?: string | null;
}

function isExpirableStep(step: string | null | undefined): boolean {
  return Boolean(step && (step.startsWith('lead_') || step.startsWith('adm_')));
}

export function createSessionRepository(db: D1Database) {
  return {
    async saveUser(user: TelegramUserLike): Promise<void> {
      await db
        .prepare(`INSERT INTO listing_users(telegram_id, username, first_name, updated_at)
          VALUES (?, ?, ?, unixepoch())
          ON CONFLICT(telegram_id) DO UPDATE SET
            username = excluded.username,
            first_name = excluded.first_name,
            updated_at = unixepoch()`)
        .bind(String(user.id), user.username ?? null, user.first_name ?? null)
        .run();
    },

    async findUser(telegramId: number | string): Promise<UserRow | null> {
      return db
        .prepare('SELECT telegram_id, username, first_name, phone FROM listing_users WHERE telegram_id = ?')
        .bind(String(telegramId))
        .first<UserRow>();
    },

    async saveUserContact(telegramId: number | string, firstName: string, phone: string | null): Promise<void> {
      await db
        .prepare(`INSERT INTO listing_users(telegram_id, first_name, phone, updated_at)
          VALUES (?, ?, ?, unixepoch())
          ON CONFLICT(telegram_id) DO UPDATE SET
            first_name = excluded.first_name,
            phone = COALESCE(excluded.phone, listing_users.phone),
            updated_at = unixepoch()`)
        .bind(String(telegramId), firstName, phone)
        .run();
    },

    async createLead({ telegramId, listingId, clientName, clientPhone, preferredTime = null }: CreateLeadInput): Promise<number> {
      const result = await db
        .prepare(`INSERT INTO listing_leads(telegram_id, listing_id, client_name, client_phone, status, preferred_time)
          VALUES (?, ?, ?, ?, 'new', ?)`)
        .bind(String(telegramId), listingId, clientName, clientPhone, preferredTime)
        .run();
      return result.meta.last_row_id;
    },

    async getSession(telegramId: number | string, nowSec: number = Math.floor(Date.now() / 1000)): Promise<UserSession> {
      const row = await db
        .prepare('SELECT * FROM listing_user_sessions WHERE telegram_id = ?')
        .bind(String(telegramId))
        .first<SessionRow>();
      if (!row) {
        return {
          telegram_id: String(telegramId),
          step: null,
          filter: {},
          pending_listing_id: null,
          admin_draft: null,
        };
      }
      let filter: ListingFilter = {};
      let adminDraft: AdminDraft | null = null;
      try { filter = JSON.parse(row.filter_json || '{}') as ListingFilter; } catch { filter = {}; }
      try {
        adminDraft = row.admin_draft_json ? (JSON.parse(row.admin_draft_json) as AdminDraft) : null;
      } catch {
        adminDraft = null;
      }

      const expired = typeof row.updated_at === 'number'
        && isExpirableStep(row.step)
        && (nowSec - row.updated_at) > SESSION_TTL_SECONDS;

      if (expired) {
        await db
          .prepare(`UPDATE listing_user_sessions
            SET step = NULL, pending_listing_id = NULL, admin_draft_json = NULL, updated_at = unixepoch()
            WHERE telegram_id = ?`)
          .bind(String(telegramId))
          .run();
        return { telegram_id: row.telegram_id, step: null, filter, pending_listing_id: null, admin_draft: null };
      }

      return {
        telegram_id: row.telegram_id,
        step: row.step,
        filter,
        pending_listing_id: row.pending_listing_id,
        admin_draft: adminDraft,
      };
    },

    async claimSessionStep(telegramId: number | string, expectedStep: string, nextStep: string): Promise<boolean> {
      const result = await db
        .prepare(`UPDATE listing_user_sessions
          SET step = ?, updated_at = unixepoch()
          WHERE telegram_id = ? AND step = ?`)
        .bind(nextStep, String(telegramId), expectedStep)
        .run();
      return Boolean(result.meta.changes);
    },

    async saveSession(telegramId: number | string, patch: SessionPatch) {
      const current = await this.getSession(telegramId);
      const next = {
        step: patch.step !== undefined ? patch.step : current.step,
        filter: patch.filter !== undefined ? patch.filter : current.filter,
        pendingListingId: patch.pendingListingId !== undefined ? patch.pendingListingId : current.pending_listing_id,
        adminDraft: patch.adminDraft !== undefined ? patch.adminDraft : current.admin_draft,
      };
      await db
        .prepare(`INSERT INTO listing_user_sessions(
            telegram_id, step, filter_json, pending_listing_id, admin_draft_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, unixepoch())
          ON CONFLICT(telegram_id) DO UPDATE SET
            step = excluded.step,
            filter_json = excluded.filter_json,
            pending_listing_id = excluded.pending_listing_id,
            admin_draft_json = excluded.admin_draft_json,
            updated_at = unixepoch()`)
        .bind(
          String(telegramId),
          next.step ?? null,
          JSON.stringify(next.filter ?? {}),
          next.pendingListingId ?? null,
          next.adminDraft ? JSON.stringify(next.adminDraft) : null,
        )
        .run();
      return next;
    },
  };
}
