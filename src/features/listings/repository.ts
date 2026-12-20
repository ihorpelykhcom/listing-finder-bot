import type { D1Database } from '@cloudflare/workers-types';
import type {
  Listing,
  ListingFilter,
  ListingMatchTarget,
  ListingRow,
  SavedSearchRow,
  SortOption,
} from '../../shared/types.ts';
import { doesListingMatchAlert, hydrateListing, normalizeDistrict, parsePhotos } from './helpers.ts';
import { createSessionRepository } from './session-repository.ts';

export { doesListingMatchAlert, normalizeDistrict, parsePhotos };

const SORT_SQL: Readonly<Record<SortOption, string>> = Object.freeze({
  newest: 'id DESC',
  price_asc: 'price_usd ASC, id DESC',
  price_desc: 'price_usd DESC, id DESC',
  area_desc: 'area_sqm DESC, id DESC',
});

export interface SearchOptions {
  page?: number;
  pageSize?: number;
  sort?: SortOption;
}

export interface SearchPageResult {
  total: number;
  items: Listing[];
}

function buildFilterWhere(filter: ListingFilter): { where: string; params: unknown[] } {
  const conditions: string[] = ['active = 1'];
  const params: unknown[] = [];

  if (filter.dealType) {
    conditions.push('deal_type = ?');
    params.push(filter.dealType);
  }
  if (filter.propertyType) {
    conditions.push('property_type = ?');
    params.push(filter.propertyType);
  }
  if (filter.district) {
    conditions.push('LOWER(TRIM(district)) = LOWER(?)');
    params.push(normalizeDistrict(filter.district));
  }
  if (filter.rooms !== undefined && filter.rooms !== null) {
    if (filter.rooms >= 3) conditions.push('rooms >= 3');
    else {
      conditions.push('rooms = ?');
      params.push(filter.rooms);
    }
  }
  if (filter.maxPriceUsd) {
    conditions.push('price_usd <= ?');
    params.push(filter.maxPriceUsd);
  }
  if (filter.petsAllowed) conditions.push('pets_allowed = 1');
  if (filter.hasGenerator) conditions.push('has_generator = 1');
  if (filter.nearMetro) conditions.push('near_metro = 1');

  return { where: conditions.join(' AND '), params };
}

export function createListingRepository(db: D1Database) {
  const sessionRepo = createSessionRepository(db);

  return {
    ...sessionRepo,

    async listDistricts(): Promise<string[]> {
      const { results } = await db
        .prepare('SELECT DISTINCT TRIM(district) AS district FROM listing_items WHERE active = 1 ORDER BY district')
        .all<{ district: string }>();
      const seen = new Set<string>();
      const normalized: string[] = [];
      for (const r of results) {
        const name = normalizeDistrict(r.district);
        const key = name.toLowerCase();
        if (name && !seen.has(key)) {
          seen.add(key);
          normalized.push(name);
        }
      }
      return normalized.sort((a, b) => a.localeCompare(b, 'uk'));
    },

    async searchListings(filter: ListingFilter = {}, options: SearchOptions = {}): Promise<Listing[]> {
      const { where, params } = buildFilterWhere(filter);
      const sort = options.sort ?? filter.sort ?? 'price_asc';
      const orderBy = SORT_SQL[sort] ?? SORT_SQL.price_asc;
      const pageSize = Math.max(1, Math.min(200, options.pageSize ?? 200));
      const offset = Math.max(0, options.page ?? 0) * pageSize;
      const sql = `SELECT * FROM listing_items WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
      const { results } = await db.prepare(sql).bind(...params, pageSize, offset).all<ListingRow>();
      return results.map((row) => hydrateListing(row)!);
    },

    async searchListingsPage(filter: ListingFilter = {}, options: SearchOptions = {}): Promise<SearchPageResult> {
      const { where, params } = buildFilterWhere(filter);
      const sort = options.sort ?? filter.sort ?? 'price_asc';
      const orderBy = SORT_SQL[sort] ?? SORT_SQL.price_asc;
      const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 10));
      const offset = Math.max(0, options.page ?? 0) * pageSize;
      const [countRes, rowsRes] = await db.batch([
        db.prepare(`SELECT COUNT(*) AS count FROM listing_items WHERE ${where}`).bind(...params),
        db.prepare(`SELECT * FROM listing_items WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
          .bind(...params, pageSize, offset),
      ]);
      const total = (countRes.results[0] as { count: number } | undefined)?.count ?? 0;
      const items = (rowsRes.results as unknown as ListingRow[]).map((row) => hydrateListing(row)!);
      return { total, items };
    },

    async findById(id: number): Promise<Listing | null> {
      const row = await db.prepare('SELECT * FROM listing_items WHERE id = ? AND active = 1').bind(id).first<ListingRow>();
      return hydrateListing(row);
    },

    async isFavorite(telegramId: number | string, listingId: number): Promise<boolean> {
      const row = await db.prepare('SELECT 1 FROM listing_favorites WHERE telegram_id = ? AND listing_id = ?').bind(String(telegramId), listingId).first();
      return Boolean(row);
    },

    async toggleFavorite(telegramId: number | string, listingId: number): Promise<boolean> {
      const exists = await this.isFavorite(telegramId, listingId);
      if (exists) {
        await db.prepare('DELETE FROM listing_favorites WHERE telegram_id = ? AND listing_id = ?').bind(String(telegramId), listingId).run();
        return false;
      }
      await db.prepare('INSERT OR IGNORE INTO listing_favorites(telegram_id, listing_id) VALUES (?, ?)').bind(String(telegramId), listingId).run();
      return true;
    },

    async listFavorites(telegramId: number | string): Promise<Listing[]> {
      const { results } = await db
        .prepare(`SELECT l.* FROM listing_items l
          JOIN listing_favorites f ON f.listing_id = l.id
          WHERE f.telegram_id = ? AND l.active = 1
          ORDER BY f.created_at DESC`)
        .bind(String(telegramId))
        .all<ListingRow>();
      return results.map((row) => hydrateListing(row)!);
    },

    async saveAlert(telegramId: number | string, filter: ListingFilter): Promise<number> {
      const normalizedDistrict = filter.district ? normalizeDistrict(filter.district) : null;
      const result = await db
        .prepare(`INSERT INTO listing_saved_searches(
            telegram_id, deal_type, district, rooms, max_price_usd,
            pets_allowed, has_generator, near_metro, active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`)
        .bind(
          String(telegramId),
          filter.dealType ?? null,
          normalizedDistrict,
          filter.rooms ?? null,
          filter.maxPriceUsd ?? null,
          filter.petsAllowed ? 1 : 0,
          filter.hasGenerator ? 1 : 0,
          filter.nearMetro ? 1 : 0,
        )
        .run();
      return result.meta.last_row_id;
    },

    async listAlertsForUser(telegramId: number | string): Promise<SavedSearchRow[]> {
      const { results } = await db
        .prepare('SELECT * FROM listing_saved_searches WHERE telegram_id = ? AND active = 1 ORDER BY id DESC LIMIT 10')
        .bind(String(telegramId))
        .all<SavedSearchRow>();
      return results;
    },

    async deleteAlert(alertId: number, telegramId: number | string): Promise<void> {
      await db
        .prepare('DELETE FROM listing_saved_searches WHERE id = ? AND telegram_id = ?')
        .bind(alertId, String(telegramId))
        .run();
    },

    async findMatchingSubscribers(listing: ListingMatchTarget): Promise<string[]> {
      const { results } = await db
        .prepare('SELECT * FROM listing_saved_searches WHERE active = 1')
        .all<SavedSearchRow>();
      const matchedUsers = new Set<string>();
      for (const alert of results) {
        if (doesListingMatchAlert(listing, alert)) matchedUsers.add(alert.telegram_id);
      }
      return [...matchedUsers];
    },
  };
}

export type ListingRepository = ReturnType<typeof createListingRepository>;
