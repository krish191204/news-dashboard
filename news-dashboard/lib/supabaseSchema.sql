-- lib/supabaseSchema.sql
-- Run this once in the Supabase SQL editor (Project → SQL Editor → New query).
-- Creates the two tables we need. TTL is implemented lazily in app code
-- (lib/supabase.js calls cleanupOldTweets() on each read) so we don't need
-- pg_cron. If you want a hard cron, enable pg_cron extension and add:
--   select cron.schedule('tweet-ttl', '*/30 * * * *',
--     $$ delete from tweets where created_at < now() - interval '48 hours' $$);
--
-- If you already applied an earlier version of this schema, also run the
-- idempotent ALTER TABLE statements at the bottom of this file.

create table if not exists tweets (
  tweet_id text primary key,
  text text not null,
  created_at timestamptz not null,
  author_id text not null,
  author_handle text,
  author_name text,
  public_metrics jsonb not null default '{}'::jsonb,
  possibly_sensitive boolean not null default false,
  lang text not null default 'en',
  fetched_at timestamptz not null default now(),
  -- Original source URL. For Twitter rows this is a synthesized
  -- https://twitter.com/i/web/status/<id> link. For RSS rows (`rss:*`
  -- tweet_id prefix) this is the article URL from the feed, so clicks land on
  -- the real article instead of a 404'd Twitter status page.
  url text,
  -- Demo seed flag. Seeded fixtures set is_seed=true and seed_expires_at=now()+24h;
  -- the ranker (lib/top5.js) de-weights them so they do not permanently dominate.
  is_seed boolean not null default false,
  seed_expires_at timestamptz
);

create index if not exists tweets_created_at_idx
  on tweets (created_at desc);

create index if not exists tweets_author_handle_idx
  on tweets (author_handle);

create index if not exists tweets_is_seed_idx
  on tweets (is_seed);

create table if not exists daily_top5 (
  date date primary key,
  tweets jsonb not null,
  computed_at timestamptz not null default now()
);

-- Idempotent migrations for upgrades from an earlier schema. Each ALTER uses
-- ADD COLUMN IF NOT EXISTS, which Postgres 9.6+ supports for IF NOT EXISTS
-- on columns (requires Postgres 9.6 or Supabase hosted Postgres).
alter table tweets add column if not exists url text;
alter table tweets add column if not exists is_seed boolean not null default false;
alter table tweets add column if not exists seed_expires_at timestamptz;
