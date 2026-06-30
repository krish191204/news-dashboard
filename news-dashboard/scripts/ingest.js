// scripts/ingest.js
// Fetch the latest tweets from each account in config/accounts.json and upsert
// them via lib/store.js (Supabase when USE_SUPABASE=1, MongoDB otherwise).
// Designed to be safe to run repeatedly — existing tweet_ids are left untouched.
require("dotenv").config({ path: ".env.local" });
const fs = require("fs");
const path = require("path");
const { fetchUserTweets } = require("../lib/twitter");
const store = require("../lib/store");

function loadConfig() {
  const cfgPath = path.join(__dirname, "..", "config", "accounts.json");
  const raw = fs.readFileSync(cfgPath, "utf-8");
  return JSON.parse(raw);
}

/**
 * Convert a raw Twitter API v2 tweet into the canonical shape the rest of
 * the pipeline expects (and that matches the fixture shape in lib/fixtures.js).
 */
function toCanonicalTweet(rawTweet, account) {
  return {
    tweet_id: String(rawTweet.id),
    text: rawTweet.text || "",
    created_at: rawTweet.created_at
      ? new Date(rawTweet.created_at).toISOString()
      : new Date().toISOString(),
    author_id: String(rawTweet.author_id || (account && account.id) || ""),
    author_handle:
      (account && account.handle) ||
      (rawTweet.author_id ? String(rawTweet.author_id) : ""),
    author_name:
      (account && account.name) || (account && account.handle) || "",
    public_metrics: rawTweet.public_metrics || {
      like_count: 0,
      retweet_count: 0,
      reply_count: 0,
      quote_count: 0,
    },
    possibly_sensitive: !!rawTweet.possibly_sensitive,
    lang: rawTweet.lang || "en",
  };
}

async function runIngest() {
  const startedAt = new Date();
  console.log(`[ingest] starting at ${startedAt.toISOString()}`);

  const useSupabase = process.env.USE_SUPABASE === "1";
  const useFixtures = process.env.USE_TWITTER_FIXTURES === "1";
  const useMongo =
    !useSupabase && !useFixtures && !!process.env.MONGODB_URI;

  const cfg = loadConfig();
  let totalSeen = 0;
  let totalInserted = 0;
  let errorCount = 0;

  // Fixture mode: skip Twitter API entirely, load canned tweets and upsert.
  if (useFixtures) {
    console.log(
      `[ingest] USE_TWITTER_FIXTURES=1 — skipping Twitter fetch, using fixtures`
    );
    try {
      const { getAllTweets } = require("../lib/fixtures");
      const tweets = getAllTweets();
      totalSeen += tweets.length;
      const res = await store.upsertManyTweets(tweets);
      totalInserted += (res && res.inserted) || 0;
    } catch (err) {
      errorCount += 1;
      console.error(`[ingest] fixture upsert failed: ${err.message}`);
    }
    console.log(
      `[ingest] done. seen=${totalSeen} inserted=${totalInserted} errors=${errorCount}`
    );
    return { seen: totalSeen, inserted: totalInserted, errors: errorCount };
  }

  for (const account of cfg.accounts) {
    try {
      const tweets = await fetchUserTweets(
        account.id,
        cfg.maxResults || 10
      );
      console.log(
        `[ingest] @${account.handle} (${account.id}) — fetched ${tweets.length} tweets`
      );
      totalSeen += tweets.length;

      const canonical = (tweets || [])
        .filter((t) => !!t.id)
        .map((t) => toCanonicalTweet(t, account));

      let res;
      if (useSupabase || useMongo) {
        res = await store.upsertManyTweets(canonical);
      } else {
        console.warn(
          `[ingest] no backend configured (set USE_SUPABASE=1 or MONGODB_URI); skipping upsert for @${account.handle}`
        );
        res = { inserted: 0 };
      }
      totalInserted += (res && res.inserted) || 0;
    } catch (err) {
      errorCount += 1;
      console.error(
        `[ingest] failed for @${account.handle} (${account.id}): ${err.message}`
      );
    }
  }

  console.log(
    `[ingest] done. seen=${totalSeen} inserted=${totalInserted} errors=${errorCount}`
  );
  return { seen: totalSeen, inserted: totalInserted, errors: errorCount };
}

// Allow `node scripts/ingest.js` and programmatic imports.
if (require.main === module) {
  runIngest()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[ingest] fatal:", err);
      process.exit(1);
    });
}

module.exports = { runIngest };
