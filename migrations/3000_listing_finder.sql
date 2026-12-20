-- Shares salon-booking-db. All tables are prefixed with listing_ for isolation.
CREATE TABLE IF NOT EXISTS listing_users (
  telegram_id TEXT PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  phone TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS listing_items (
  id INTEGER PRIMARY KEY,
  deal_type TEXT NOT NULL CHECK(deal_type IN ('rent','buy')),
  property_type TEXT NOT NULL DEFAULT 'apartment' CHECK(property_type IN ('apartment','house')),
  title TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Київ',
  district TEXT NOT NULL,
  rooms INTEGER NOT NULL CHECK(rooms >= 0),
  area_sqm INTEGER NOT NULL CHECK(area_sqm > 0),
  floor_info TEXT NOT NULL DEFAULT '',
  price_usd INTEGER NOT NULL CHECK(price_usd > 0),
  metro TEXT NOT NULL DEFAULT '',
  pets_allowed INTEGER NOT NULL DEFAULT 0 CHECK(pets_allowed IN (0, 1)),
  has_generator INTEGER NOT NULL DEFAULT 0 CHECK(has_generator IN (0, 1)),
  near_metro INTEGER NOT NULL DEFAULT 0 CHECK(near_metro IN (0, 1)),
  description TEXT NOT NULL DEFAULT '',
  photos_json TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS listing_items_search ON listing_items(active, deal_type, district, rooms, price_usd);

CREATE TABLE IF NOT EXISTS listing_favorites (
  telegram_id TEXT NOT NULL REFERENCES listing_users(telegram_id),
  listing_id INTEGER NOT NULL REFERENCES listing_items(id),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(telegram_id, listing_id)
);

CREATE TABLE IF NOT EXISTS listing_saved_searches (
  id INTEGER PRIMARY KEY,
  telegram_id TEXT NOT NULL REFERENCES listing_users(telegram_id),
  deal_type TEXT,
  district TEXT,
  rooms INTEGER,
  max_price_usd INTEGER,
  pets_allowed INTEGER NOT NULL DEFAULT 0,
  has_generator INTEGER NOT NULL DEFAULT 0,
  near_metro INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS listing_saved_searches_active ON listing_saved_searches(active, deal_type);

CREATE TABLE IF NOT EXISTS listing_leads (
  id INTEGER PRIMARY KEY,
  telegram_id TEXT NOT NULL REFERENCES listing_users(telegram_id),
  listing_id INTEGER NOT NULL REFERENCES listing_items(id),
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','in_progress','viewing','closed')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS listing_leads_status ON listing_leads(status, id);

CREATE TABLE IF NOT EXISTS listing_user_sessions (
  telegram_id TEXT PRIMARY KEY,
  step TEXT,
  filter_json TEXT NOT NULL DEFAULT '{}',
  pending_listing_id INTEGER,
  admin_draft_json TEXT,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
