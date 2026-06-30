// lib/supabase.js
// Supabase client + table helpers. Mirrors the surface area of lib/db.js so
// the API routes and scripts can switch between MongoDB and Supabase with a
// single env flag (USE_SUPABASE=1).

const ws = require("ws");
const { createClient } = require("@supabase/supabase-js");

let _client = null;

function getSupabaseClient() {
  if (_client) return _client;

  const url = process.env.SUPABASE_URL;
  // Canonical secret key name: `SUPABASE_SECRET_KEY`. (Supabase renamed the
  // "service_role" JWT to "secret" in their dashboard. We accept either for
  // backwards compatibility but the canonical name is the latter.)
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(
      "[supabase] SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local"
    );
  }
  // Node 20 lacks native WebSocket — Supabase Realtime requires `ws`. We don't
  // use realtime features, but the client still constructs the transport at
  // init time. Pass it explicitly so createClient() doesn't throw.
  _client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: ws },
  });
  return _client;
}

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

/**
 * Lazy TTL — deletes rows older than 48h. Cheap because we run it once per
 * API request, not on a separate schedule.
 */
async function cleanupOldTweets() {
  const supabase = getSupabaseClient();
  const cutoff = new Date(Date.now() - FORTY_EIGHT_HOURS_MS).toISOString();
  const { error } = await supabase
    .from("tweets")
    .delete()
    .lt("created_at", cutoff);
  if (error) console.warn("[supabase] cleanupOldTweets:", error.message);
}

function rowToTweet(row) {
  if (!row) return null;
  return {
    tweet_id: row.tweet_id,
    text: row.text,
    created_at: row.created_at, // ISO string from Postgres timestamptz
    author_id: row.author_id,
    author_handle: row.author_handle,
    author_name: row.author_name,
    public_metrics: row.public_metrics || {},
    possibly_sensitive: row.possibly_sensitive,
    lang: row.lang,
    url: row.url || null,
    is_seed: row.is_seed === true,
    seed_expires_at: row.seed_expires_at || null,
  };
}

async function getRecentTweets({ since, limit = 200 } = {}) {
  await cleanupOldTweets();
  const supabase = getSupabaseClient();
  const sinceIso = (since || new Date(Date.now() - 24 * 60 * 60 * 1000)).toISOString();
  const { data, error } = await supabase
    .from("tweets")
    .select("*")
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`[supabase] getRecentTweets: ${error.message}`);
  return (data || []).map(rowToTweet);
}

async function upsertTweet(tweet) {
  const supabase = getSupabaseClient();
  const row = buildRow(tweet);
  const { error } = await supabase
    .from("tweets")
    .upsert(row, { onConflict: "tweet_id" });
  if (error) throw new Error(`[supabase] upsertTweet: ${error.message}`);
}

async function upsertManyTweets(tweets) {
  if (!tweets || tweets.length === 0) return { inserted: 0 };
  const supabase = getSupabaseClient();
  const rows = tweets.map(buildRow);
  const { data, error } = await supabase
    .from("tweets")
    .upsert(rows, { onConflict: "tweet_id" })
    .select("tweet_id");
  if (error) throw new Error(`[supabase] upsertManyTweets: ${error.message}`);
  return { inserted: (data || []).length };
}

// Internal: shape a tweet into the column list the schema expects. Centralized
// so the two upsert helpers stay in lockstep.
function buildRow(tweet) {
  // If a row is marked is_seed without an explicit seed_expires_at, give it a
  // 24-hour window so the ranker starts ignoring it within a day.
  const isSeed = tweet.is_seed === true;
  const seedExpires =
    tweet.seed_expires_at ||
    (isSeed ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null);

  return {
    tweet_id: tweet.tweet_id || tweet.id,
    text: tweet.text,
    created_at:
      typeof tweet.created_at === "string"
        ? tweet.created_at
        : new Date(tweet.created_at).toISOString(),
    author_id: tweet.author_id,
    author_handle: tweet.author_handle || null,
    author_name: tweet.author_name || null,
    public_metrics: tweet.public_metrics || {},
    possibly_sensitive: !!tweet.possibly_sensitive,
    lang: tweet.lang || "en",
    fetched_at: new Date().toISOString(),
    url: tweet.url || null,
    is_seed: isSeed,
    seed_expires_at: seedExpires,
  };
}

async function getDailyTop5(dateStr) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("daily_top5")
    .select("*")
    .eq("date", dateStr)
    .maybeSingle();
  if (error) throw new Error(`[supabase] getDailyTop5: ${error.message}`);
  return data || null;
}

async function setDailyTop5(dateStr, tweets) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("daily_top5")
    .upsert(
      {
        date: dateStr,
        tweets,
        computed_at: new Date().toISOString(),
      },
      { onConflict: "date" }
    );
  if (error) throw new Error(`[supabase] setDailyTop5: ${error.message}`);
}

module.exports = {
  getSupabaseClient,
  getRecentTweets,
  upsertTweet,
  upsertManyTweets,
  getDailyTop5,
  setDailyTop5,
  cleanupOldTweets,
  rowToTweet,
  buildRow,
};
