# News Dashboard

A self-hosted news aggregation dashboard that ingests tweets from a curated list of accounts, ranks the day's most important stories using a daily top-5 engine, and surfaces them through a clean Next.js dashboard with a swipeable daily briefing carousel. Supabase (Postgres) is the primary backend; MongoDB Atlas is supported as a legacy fallback.

## Features

- **Tweet ingestion** — Fetches recent tweets from a configurable list of Twitter accounts and persists them to the active backend.
- **Daily top-5 engine** — Scores, deduplicates, and ranks the day's stories so the most relevant five surface first.
- **Home grid** — Server-rendered Next.js 14 (App Router) page that browses the latest ingested tweets.
- **Daily briefing carousel** — A Swiper.js-powered carousel that walks through the day's top stories one card at a time.

## Tech Stack

- **Node.js** 18+
- **TypeScript** for `app/` (App Router pages and API routes); `lib/` and `scripts/` are plain JavaScript. `lib/time.js` is a special case: it uses the `.js` extension but writes ESM `export` syntax because Next.js auto-includes it on the client via the `@/lib/time` import.
- **Supabase (Postgres)** as the primary database (via the official Supabase client)
- **Next.js 14** (App Router) for the dashboard and API routes
- **Tailwind CSS** for styling
- **Swiper.js** for the daily briefing carousel
- **node-cron** for local scheduling
- **Twitter API v2** for tweet ingestion

## Project Structure

```
news-dashboard/
├── app/                                # Next.js App Router (.tsx)
│   ├── api/
│   │   ├── top5/route.ts               # GET today's daily top 5
│   │   ├── all-tweets/route.ts         # GET recent ingested tweets
│   │   ├── health/route.ts             # GET backend + row counts
│   │   └── seed/route.ts               # POST /api/seed?confirm=1 to re-seed
│   ├── daily-briefing/page.tsx         # Swiper-powered daily briefing
│   ├── page.tsx                        # Dashboard home
│   └── layout.tsx                      # Root layout
├── config/
│   └── accounts.json                   # Twitter IDs + RSS source URLs
├── lib/                                # Reusable server-side helpers (plain JS)
│   ├── db.js                           # MongoDB connection (legacy)
│   ├── twitter.js                      # Twitter API v2 client wrapper
│   ├── top5.js                         # Daily top-5 ranking logic
│   ├── store.js                        # Backend router (Supabase/Mongo/fixtures)
│   ├── supabase.js                     # Supabase client + table helpers
│   ├── supabaseSchema.sql              # Postgres schema
│   ├── fixtures.js                     # Demo fixture tweets (for offline UI)
│   └── time.js                         # "5m ago" time-ago helper (.ts, ESM)
├── scripts/                            # One-off Node scripts (plain JS)
│   ├── ingest.js                       # One-off tweet fetch (Twitter)
│   ├── ingest_rss.js                   # One-off RSS fetch (no creds)
│   ├── select_top5.js                  # Compute today's top 5
│   ├── seed_supabase.js                # Seed demo data to Supabase (is_seed=true, 24h TTL)
│   └── scheduler.js                    # Cron scheduler entry point
├── package.json
├── tsconfig.json
├── tailwind.config.js
├── next.config.js
├── .env.local                          # (gitignored) Supabase + Twitter secrets
└── .env.example                        # Committed template, no secrets
```

## Backends (Supabase is primary)

The app supports three backends, selected at runtime by environment flags. Priority order:

1. `USE_SUPABASE=1` — **Supabase Postgres** (primary). Used when this flag is set and Supabase credentials are present.
2. `USE_TWITTER_FIXTURES=1` — **In-memory fixtures** (demo). No database required; useful for local UI work and screenshots.
3. Unset, with `MONGODB_URI` set — **Legacy MongoDB Atlas** fallback for older deployments.

If none of the above match, the app fails fast with a clear error so you know which backend it expected.

Seeded fixture rows are written with `is_seed=true` and `seed_expires_at=now+24h`. The ranker divides their score by 4 so once real data flows, the briefing transitions to real news within hours.

## Real data without Twitter

If your Twitter API bearer token is broken or you just don't want to manage Twitter credentials, the project ships with a **zero-auth RSS ingest** that pulls real headlines from public news feeds.

Sources are configured in `config/accounts.json` under the `rss` array. The default set includes BBC News, Reuters World, AP News, NPR, The Guardian (World), and Ars Technica. Each entry has `{ handle, name, url }`.

Run it any time with:

```bash
npm run ingest:rss
```

It fetches each feed, converts the items into the same canonical `Tweet` shape that the Twitter ingest produces (`tweet_id` like `rss:<handle>:<guid>`, `created_at` from the feed's `pubDate`/`isoDate`, `author_handle`, etc.), and writes them through `lib/store.js` to the active backend (Supabase, MongoDB, or fixtures).

**Honest signaling.** Engagement metrics from RSS are not real, so they are zeroed out (`like_count`, `retweet_count`, `reply_count`, `quote_count` are all `0`). The home grid shows a small `[RSS]` tag next to any tweet whose `tweet_id` starts with `rss:` so viewers know the item came from an RSS feed rather than from Twitter. RSS rows are written with `is_seed=false` and carry the original article URL in the `url` column, so RSS-sourced items can be clicked through to the real source.

The RSS ingest also runs alongside the main ingest in `npm run schedule`, on a slower `*/15 * * * *` cron, so fresh headlines keep flowing even when the Twitter API path is unavailable.

## Setup (Supabase)

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Supabase project**

   - Sign up / sign in at [supabase.com](https://supabase.com) and create a new project.
   - In **Project Settings → API**, copy the **Project URL**, the **publishable** key, and the **secret** key.

3. **Apply the schema**

   - Open the **SQL Editor** in the Supabase dashboard.
   - Paste the contents of `lib/supabaseSchema.sql` and run it. This creates the `tweets` and `daily_top5` tables.

4. **Create `.env.local` at the project root**

   ```env
   SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   USE_SUPABASE=1
   # optional, for real Twitter data:
   # TWITTER_BEARER_TOKEN=AAAAA...
   # optional, in-memory demo (no DB required):
   # USE_TWITTER_FIXTURES=1
   ```

   See `.env.example` for the committed template.

   This file is gitignored — **never commit it**.

5. **Seed the demo data**

   ```bash
   npm run seed:supabase
   ```

6. **Start the dev server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Available scripts

- `npm run dev` — Start the Next.js dev server at http://localhost:3000.
- `npm run build` — Production build of the Next.js app.
- `npm run start` — Run the production build (after `build`).
- `npm run ingest` — One-off tweet fetch from the configured accounts into the active backend.
- `npm run ingest:rss` — One-off RSS ingest from the public feeds configured in `config/accounts.json` into the active backend (no Twitter credentials required).
- `npm run select-top5` — Compute today's top 5 stories immediately.
- `npm run seed:supabase` — Seed Supabase with demo tweets and a sample daily top 5.
- `npm run schedule` — Start the cron-based scheduler (ingest every 30 minutes, top 5 at 00:05 UTC).

## Real Twitter data

Optional. The default Supabase seed populates demo content so the UI is immediately useful. To pull real tweets instead:

1. Sign in at [developer.twitter.com](https://developer.twitter.com) and regenerate an **app-only Bearer Token** under your App's **Keys and tokens**. The token must start with `AAAAA…`.
2. In `.env.local`, uncomment `TWITTER_BEARER_TOKEN` and paste the new token.
3. Confirm `USE_SUPABASE=1` is set and `USE_TWITTER_FIXTURES` is **not** set.
4. Run:

   ```bash
   npm run ingest
   ```

   Tweets are persisted to Supabase; then run `npm run select-top5` to refresh the daily briefing.

## MongoDB (legacy)

If neither `USE_SUPABASE=1` nor `USE_TWITTER_FIXTURES=1` is set, the app falls back to **MongoDB Atlas** using `MONGODB_URI` from `.env.local`. This path is kept for backwards compatibility but is no longer the recommended setup — prefer Supabase.

## Verify it's working

With the dev server running:

```bash
# Health check — reports the active backend and row counts.
curl http://localhost:3000/api/health

# Today's daily top 5.
curl http://localhost:3000/api/top5
```

`/api/health` should show `backend: "supabase"` (or `"fixtures"` / `"mongodb"` depending on your env) along with counts for `tweets` and `daily_top5`.

## Security

You have just pasted **live credentials** into `.env.local`:

- Supabase URL, publishable key, and secret key.
- Optionally a Twitter API v2 Bearer Token.
- Optionally a MongoDB Atlas connection string.

Take these precautions:

- **Never commit `.env.local` to source control.** The repository's `.gitignore` already excludes it — verify with `git status` before pushing.
- If these credentials were ever pasted into chat, uploaded in a screenshot, or pushed to a public repository, **rotate them immediately** from the Supabase dashboard (and Twitter / MongoDB if used) and update `.env.local` with the new values.
- **Do not enable Row Level Security (RLS) on Supabase tables without first writing policies** — turning RLS on without policies will silently break reads and writes from the app.

## License

MIT
