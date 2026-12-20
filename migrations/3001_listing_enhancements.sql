-- Additive enhancements for listing statuses and viewing time preferences.
ALTER TABLE listing_items
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active', 'paused', 'sold', 'rented'));

ALTER TABLE listing_leads
  ADD COLUMN preferred_time TEXT;
