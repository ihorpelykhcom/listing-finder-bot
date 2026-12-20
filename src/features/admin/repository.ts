import type { D1Database } from '@cloudflare/workers-types';
import type {
  AdminAnalytics,
  AdminDraft,
  LeadDetailRow,
  LeadListItem,
  LeadStatus,
  Listing,
  ListingRow,
  ListingStatus,
} from '../../shared/types.ts';
import { hydrateListing, normalizeDistrict } from '../listings/helpers.ts';

interface CountRow {
  count: number;
}

export function createAdminRepository(db: D1Database) {
  return {
    async getAnalytics(): Promise<AdminAnalytics> {
      const [activeListings, totalLeads, newLeads, activeAlerts] = await db.batch([
        db.prepare('SELECT COUNT(*) AS count FROM listing_items WHERE active = 1'),
        db.prepare('SELECT COUNT(*) AS count FROM listing_leads'),
        db.prepare("SELECT COUNT(*) AS count FROM listing_leads WHERE status = 'new'"),
        db.prepare('SELECT COUNT(*) AS count FROM listing_saved_searches WHERE active = 1'),
      ]);
      return {
        activeListings: (activeListings.results[0] as CountRow | undefined)?.count ?? 0,
        totalLeads: (totalLeads.results[0] as CountRow | undefined)?.count ?? 0,
        newLeads: (newLeads.results[0] as CountRow | undefined)?.count ?? 0,
        activeAlerts: (activeAlerts.results[0] as CountRow | undefined)?.count ?? 0,
      };
    },

    async findListingById(id: number): Promise<Listing | null> {
      const row = await db
        .prepare('SELECT * FROM listing_items WHERE id = ?')
        .bind(id)
        .first<ListingRow>();
      return hydrateListing(row);
    },

    async listListingsPage(page = 0, pageSize = 8): Promise<{ total: number; items: Listing[] }> {
      const offset = Math.max(0, page) * pageSize;
      const [countRes, rowsRes] = await db.batch([
        db.prepare('SELECT COUNT(*) AS count FROM listing_items'),
        db.prepare('SELECT * FROM listing_items ORDER BY active DESC, id DESC LIMIT ? OFFSET ?')
          .bind(pageSize, offset),
      ]);
      return {
        total: (countRes.results[0] as CountRow | undefined)?.count ?? 0,
        items: (rowsRes.results as unknown as ListingRow[]).map((r) => hydrateListing(r)!),
      };
    },

    async toggleListingActive(id: number): Promise<void> {
      await db
        .prepare(`UPDATE listing_items
          SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END,
              status = CASE WHEN active = 1 THEN 'paused' ELSE 'active' END,
              updated_at = unixepoch()
          WHERE id = ?`)
        .bind(id)
        .run();
    },

    async setListingStatus(id: number, status: ListingStatus): Promise<void> {
      const active = status === 'active' ? 1 : 0;
      await db
        .prepare('UPDATE listing_items SET active = ?, status = ?, updated_at = unixepoch() WHERE id = ?')
        .bind(active, status, id)
        .run();
    },

    async deleteListing(id: number): Promise<void> {
      await db.batch([
        db.prepare('DELETE FROM listing_favorites WHERE listing_id = ?').bind(id),
        db.prepare('DELETE FROM listing_leads WHERE listing_id = ?').bind(id),
        db.prepare('DELETE FROM listing_items WHERE id = ?').bind(id),
      ]);
    },

    async createListing(item: AdminDraft): Promise<number> {
      const result = await db
        .prepare(`INSERT INTO listing_items(
            deal_type, property_type, title, city, district, rooms, area_sqm, floor_info,
            price_usd, metro, pets_allowed, has_generator, near_metro, description, photos_json, active, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active')`)
        .bind(
          item.dealType ?? 'rent',
          item.propertyType || 'apartment',
          (item.title ?? '').trim(),
          (item.city || 'Київ').trim(),
          normalizeDistrict(item.district ?? ''),
          item.rooms ?? 1,
          item.areaSqm ?? 1,
          (item.floorInfo || '').trim(),
          item.priceUsd ?? 1,
          (item.metro || '').trim(),
          item.petsAllowed ? 1 : 0,
          item.hasGenerator ? 1 : 0,
          item.nearMetro ? 1 : 0,
          (item.description || '').trim(),
          JSON.stringify(item.photos || []),
        )
        .run();
      return result.meta.last_row_id;
    },

    async listLeadsPage(page = 0, pageSize = 8): Promise<{ total: number; items: LeadListItem[] }> {
      const offset = Math.max(0, page) * pageSize;
      const [countRes, rowsRes] = await db.batch([
        db.prepare('SELECT COUNT(*) AS count FROM listing_leads'),
        db.prepare(`SELECT l.id, l.telegram_id, l.listing_id, l.client_name, l.client_phone,
            l.status, l.preferred_time, l.created_at,
            i.title AS listing_title, i.price_usd, i.deal_type
          FROM listing_leads l
          LEFT JOIN listing_items i ON i.id = l.listing_id
          ORDER BY CASE l.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'viewing' THEN 2 ELSE 3 END,
                   l.id DESC
          LIMIT ? OFFSET ?`).bind(pageSize, offset),
      ]);
      return {
        total: (countRes.results[0] as CountRow | undefined)?.count ?? 0,
        items: rowsRes.results as unknown as LeadListItem[],
      };
    },

    async findLeadById(id: number): Promise<LeadDetailRow | null> {
      return db
        .prepare(`SELECT l.*, i.title AS listing_title, i.district, i.price_usd, i.deal_type
          FROM listing_leads l
          LEFT JOIN listing_items i ON i.id = l.listing_id
          WHERE l.id = ?`)
        .bind(id)
        .first<LeadDetailRow>();
    },

    async updateLeadStatus(id: number, status: LeadStatus): Promise<boolean> {
      const result = await db
        .prepare('UPDATE listing_leads SET status = ?, updated_at = unixepoch() WHERE id = ?')
        .bind(status, id)
        .run();
      return Boolean(result.meta.changes);
    },
  };
}

export type AdminRepository = ReturnType<typeof createAdminRepository>;
