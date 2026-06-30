# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Next.js 14 dashboard that pulls news (RSS + optional Twitter) into a Postgres
backend (Supabase primary, MongoDB legacy) and surfaces a daily top-5 via a
Swiper carousel. The home page (`/`) shows a tweet grid; `/daily-briefing` is the
top-5 carousel; `/api/*` exposes JSON.

## Commands

```bash
npm install                 # install deps (~300MB; no native build step)
npm run dev                 # http://localhost:3000 (force-dynamic on every page)
npm run build               # production build; reads .next/BUILD_ID
npm run ingest              # Twitter API ingest (needs TWITTER_BEARER_TOKEN)
npm run ingest:rss          # zero-auth RSS ingest from config/accounts.json
npm run select-top5         # recompute today's daily top 5
npm run seed:supabase       # populate Supabase with demo fixtures
npm run schedule            # long-lived cron loop (Twitter 30m, RSS 15m, top5 00:05 UTC)
npm run smoke               # smoke test against /api/health
npm run lint                # next lint
```

No test framework is wired up — `scripts/smoke_test.js` is the only test entry
and it just curls `/api/health`. Don't add jest/vitest without confirmation.

## Architecture (read before touching)

**Language split:** `app/` is TypeScript (`.tsx`/`.ts`); `lib/` and `scripts/`
are plain JavaScript (`.js`) using CommonJS (`require`/`module.exports`). The
single ESM-via-`.js` exception is `lib/time.js` (uses `export function`) —
Next.js auto-bundles it client-side via the `@/lib/time` import in
`app/page.tsx` and `app/daily-briefing/page.tsx`. Don't change that.

Because the JS files have no built-in TypeScript types, three ambient
declaration files provide the shape:

- `lib/store.d.ts` — re-exports a shared `Tweet` type + declares
  `getRecentTweets`, `getDailyTop5`, `setDailyTop5`, `upsertManyTweets`, `backend`.
- `lib/supabase.d.ts` — declares the Supabase client surface.
- `lib/fixtures.d.ts` — declares `getAllTweets`, `getTop5`, `getTodayUtc`.

If you add a new exported function in any of these `.js` files, add its
declaration in the matching `.d.ts` or the route handler that calls it will
fail `npm run build` with implicit-any.

**Backend resolution** lives in `lib/store.js`. Precedence (first match wins):

1. `USE_SUPABASE=1` + `SUPABASE_URL` + `SUPABASE_SECRET_KEY` → Supabase
2. `USE_TWITTER_FIXTURES=1` → in-memory fixtures (`lib/fixtures.js`)
3. `MONGODB_URI` → legacy MongoDB Atlas

The same env-flag precedence is duplicated in `app/page.tsx` (the `BACKEND`
constant at the top) for display purposes — keep them in sync.

**Ranking:** `lib/top5.js` is the single source of truth. It is invoked from
`scripts/select_top5.js`, `app/api/top5/route.ts`, and indirectly from
`lib/fixtures.js#getTop5`. Three behaviors layered on top of plain
engagement/time:

- RSS items (`tweet_id` starts with `rss:`) get a synthetic recency-weighted
  floor so engagement=0 doesn't disqualify them.
- Per-source dedup: max 1 row per `author_handle` in the top 5 (greedy fill).
- `is_seed=true` rows have their score divided by `SEED_PENALTY` (4), so demo
  fixtures fade out within ~24h once real data arrives.

**Seed TTL:** `scripts/seed_supabase.js` writes fixtures with
`is_seed=true` and `seed_expires_at=now+24h` (via `lib/supabase.js#buildRow`).
The `lib/supabase.js#buildRow` helper is what actually shapes the row — never
construct the row inline at the call site; always go through `buildRow` or
`upsertTweet`/`upsertManyTweets`.

**Click-through URLs:** the ingest pipeline preserves the original article URL
in the `url` column. The frontend renders `tweet.url` if present, else falls
back to `https://twitter.com/i/web/status/${tweet_id}` (synthesis). Without
this fallback, RSS rows would 404 on click.

**Caching:** `app/api/top5/route.ts` has a 30s in-memory cache (60s for
historical dates) keyed by date string. `cache = { key, expiresAt, value }`.
The route is server-rendered (`runtime = "nodejs"`, `dynamic = "force-dynamic"`).

**Scheduler safety:** `scripts/scheduler.js` has SIGTERM/SIGINT handlers,
`uncaughtException`/`unhandledRejection` loggers (no exit), and an in-flight
mutex per job (`ingest`, `rss-ingest`, `top5`) so concurrent cron ticks for
the same job short-circuit instead of stacking DB contention. There is no
supervisor; `npm run schedule` must be run under tmux/systemd/pm2.

## Patterns to follow

- **Read `lib/supabase.js` end-to-end before changing the schema.** New
  columns must be added in three places: the SQL file (`lib/supabaseSchema.sql`,
  both the `CREATE TABLE` body AND the `ALTER TABLE ADD COLUMN IF NOT EXISTS`
  block at the bottom), the `buildRow` map, the `rowToTweet` inverse, and the
  matching entries in `lib/store.d.ts` and `lib/supabase.d.ts`.
- **Don't change backend precedence or hot routes without updating
  `app/page.tsx`'s `BACKEND` constant to match.** It's used for the demo-mode
  banner and empty-state copy.
- **Don't reach for fixtures as a fallback inside a real path.** The fixtures
  module is intentionally separate. If you find yourself adding a
  `if (!data) return getAllTweets()` branch, that's a bug — surface the
  empty state instead.
- **Don't add a new `.ts/.tsx` file under `lib/`.** Keep `lib/` as JS. The
  exception is the `.d.ts` ambient files, which are types only.
- **Don't introduce a new env var prefix.** The pattern is plain
  `UPPER_SNAKE_CASE`. Only `NEXT_PUBLIC_*` is allowed when the value must
  reach client components (currently only `NEXT_PUBLIC_USE_SUPABASE` and
  `NEXT_PUBLIC_USE_TWITTER_FIXTURES` in `app/daily-briefing/page.tsx`).

## Common gotchas

- **RLS is OFF on Supabase.** The schema has no policies. All access goes
  through the service-role key (`SUPABASE_SECRET_KEY`). If you ever expose the
  DB via anon reads, add `ALTER TABLE … ENABLE ROW LEVEL SECURITY` plus
  policies first, or reads will silently return empty.
- **Twitter API token format is `AAAAA…`.** The README documents this. If you
  see a token starting with `new1_…` or `Bearer …` in any config file, it's a
  fake — delete it.
- **`app/daily-briefing/page.tsx` requires `swiper/css`, `swiper/css/navigation`,
  and `swiper/css/pagination`** to render correctly. Don't strip those imports
  during cleanup.
- **Clean `.next` before relying on a build test.** `next build` reuses stale
  artifacts and will report a "successful" build against outdated code.
- **The seeded fixtures are demo content.** They will appear in rankings with
  a 4x score penalty applied for 24h, then ignored by `seed_expires_at`. Don't
  replace them with new fake content — modify `lib/fixtures.js`'s `text` fields
  or reduce the fixture count instead.

## Files I shouldn't have to explain

- `config/accounts.json` — Twitter ID list + RSS source list. Edit this to
  add/remove sources; the scripts re-read it on every run.
- `.env.local` — live secrets, gitignored. Contains the real Supabase
  `sb_secret_…` value. Don't commit, don't echo, don't paste in chat. The
  literal service-role key in this repo should be considered public — rotate
  it from the Supabase dashboard immediately, then re-seed.
- `.env.example` — committed template, no secrets, documents the canonical
  variable names.
- `.gitignore` — already excludes `.env*`, `.next/`, `node_modules/`,
  `*.pem`, `tsconfig.tsbuildinfo`.

## Where things live, by responsibility

| Want to… | File |
|---|---|
| Change the top-5 formula | `lib/top5.js` |
| Change what gets written to the `tweets` table | `lib/supabase.js#buildRow` + matching `.d.ts` |
| Add a new ingest source | `config/accounts.json` + a new `scripts/ingest_*.js` |
| Change the empty-state UI | `app/page.tsx` and `app/daily-briefing/page.tsx` |
| Change cache TTL | `app/api/top5/route.ts` (search for `30_000` / `60_000`) |
| Change scheduler cadence | `scripts/scheduler.js` (cron expressions inline) |
| Change RLS / add columns | `lib/supabaseSchema.sql` (both the create + the migration block) |
