# Listing finder bot

Real estate search & lead-generation Telegram bot built with Node.js, grammY, NVIDIA AI natural-language filter parsing, Cloudflare Workers, and the shared Cloudflare D1 database (`salon-booking-db`, all tables prefixed `listing_`).

## Key features

- **Interactive Photo Gallery + Media Albums:** Every listing supports 4–5+ photos with in-place gallery flipping (`◀️ Фото` / `Фото ▶️`) and one-tap full album delivery (`📷 Усі фото альбомом`).
- **Two Search Modes:** Step-by-step button wizard (deal type, district, rooms, budget, tags) AND free-text AI search powered by NVIDIA NIM with automatic local fallback.
- **Favorites & Saved-Search Alerts:** Users can bookmark listings and subscribe to filters — whenever a realtor publishes a matching listing in `/admin`, subscribers get notified automatically.
- **Viewing Leads & Realtor CRM (`/admin`):** Captures viewing requests with contact sharing, tracks lead statuses (`new` → `in_progress` → `viewing` → `closed`), and includes an in-bot wizard to publish new listings with photos.
