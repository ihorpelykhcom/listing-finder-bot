# Listing Finder Bot

Real estate catalog & AI search Telegram bot with saved alerts, side-by-side comparison, viewing leads, and admin wizard on Cloudflare Workers + D1.

## Features

- Natural-language property search powered by AI filter parsing with regex fallback
- Photo carousel cards with price/m², sorting, favorites, and side-by-side comparison (up to 3)
- Saved search alerts with normalized case-insensitive district matching
- Viewing lead flow with confirmation step, preferred time slot, and admin status pipeline
- Full admin listing wizard (`property_type`, `city`, `floor`, `metro`, flags) + AI text-paste quick-add
- HTML-safe truncation, numeric `callback_data` indices, pagination, and session TTL

## Tech Stack

- **Runtime:** Cloudflare Workers (`compatibilityDate: 2026-12-06`)
- **Language:** Strict TypeScript (`<= 200` lines per source module)
- **Bot Framework:** [grammY](https://grammy.dev/)
- **Database:** Cloudflare D1 (parameterized SQL)
- **Tests:** Node.js native test runner (`node --test`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)

## Architecture

```text
src/
├── app
│   ├── create-bot.ts
│   └── webhook.ts
├── config
│   └── env.ts
├── features
│   ├── admin
│   │   ├── handlers.ts
│   │   ├── helpers.ts
│   │   ├── repository.ts
│   │   ├── views.ts
│   │   ├── wizard-handlers.ts
│   │   └── wizard-keyboards.ts
│   ├── ai
│   │   ├── draft-parser.ts
│   │   ├── parser.ts
│   │   └── rate-limiter.ts
│   └── listings
│       ├── carousel.ts
│       ├── compare.ts
│       ├── filter-handlers.ts
│       ├── handlers.ts
│       ├── helpers.ts
│       ├── keyboards.ts
│       ├── lead-handlers.ts
│       ├── repository.ts
│       └── session-repository.ts
├── shared
│   ├── crypto.ts
│   ├── html.ts
│   ├── menu-labels.ts
│   ├── notifications.ts
│   ├── phone.ts
│   ├── telegram.ts
│   ├── time.ts
│   └── types.ts
└── index.ts
```

## Environment Variables & Secrets

Copy `.dev.vars.example` to `.dev.vars` for local development. **Never commit `.dev.vars` or real tokens.**

| Name | Type | Description |
|---|---|---|
| `BOT_TOKEN` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `WEBHOOK_SECRET` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `NVIDIA_API_KEY` | Secret | Required secret configured via Cloudflare Dashboard / `cf deploy --secrets-file` |
| `BOT_ID` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `PUBLIC_URL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `AI_BASE_URL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `AI_MODEL` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `AGENCY_NAME` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `ADMIN_IDS` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |
| `TIME_ZONE` | Var | Environment variable (set in `cloudflare.config.ts` or Cloudflare Dashboard) |

## Quick Start

**Prerequisites:** Node.js >= 22.18 and a Cloudflare account.

```bash
npm install
cp .dev.vars.example .dev.vars
# Fill in your secrets in .dev.vars
npm run typecheck
npm test
npm run dev
```

## Database Migrations

Migrations are stored in `migrations/`:

- `migrations/3000_listing_finder.sql`
- `migrations/3001_listing_enhancements.sql`

Replace `YOUR_D1_DATABASE_ID` in `cloudflare.config.ts` and `package.json` (or configure the `DB` binding in the Cloudflare Dashboard), then run:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

## Deployment & Webhook

Deploy via Cloudflare Workers (Dashboard GitHub integration or CLI):

```bash
npx cf deploy --secrets-file .dev.vars
```

Register your Telegram webhook using **your own** deployed Worker URL:

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<YOUR_WORKER_DOMAIN>/webhook","secret_token":"<WEBHOOK_SECRET>"}'
```

Health check endpoint:

```text
GET https://<YOUR_WORKER_DOMAIN>/health
```

Returns `200 OK` with `{"ok": true, "botId": "...", "db": "ok", "timestamp": "..."}` (or `503` if D1 is unreachable).

## Testing

Unit tests (`tests/listing.test.ts`):

```bash
npm test
```

## License

[MIT](./LICENSE)
