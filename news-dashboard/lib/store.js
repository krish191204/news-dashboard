// lib/store.js
// Single entry point that picks MongoDB / Supabase / fixtures based on env.
// Callers don't need to know which backend is active.

const USE_SUPABASE =
  process.env.USE_SUPABASE === "1" && !!process.env.SUPABASE_URL;
const USE_FIXTURES = process.env.USE_TWITTER_FIXTURES === "1";
const USE_MONGO =
  !USE_SUPABASE && !USE_FIXTURES && !!process.env.MONGODB_URI;

function backend() {
  if (USE_SUPABASE) return "supabase";
  if (USE_FIXTURES) return "fixtures";
  if (USE_MONGO) return "mongodb";
  return "none";
}

async function getRecentTweets(opts = {}) {
  if (USE_SUPABASE) {
    const { getRecentTweets } = require("./supabase");
    return getRecentTweets(opts);
  }
  if (USE_MONGO) {
    const { getDb } = require("./db");
    const db = await getDb();
    const since = opts.since || new Date(Date.now() - 24 * 60 * 60 * 1000);
    const docs = await db
      .collection("tweets")
      .find({ created_at: { $gte: since } })
      .sort({ created_at: -1 })
      .limit(opts.limit || 200)
      .toArray();
    return docs;
  }
  // fixtures
  const { getAllTweets } = require("./fixtures");
  return getAllTweets();
}

async function getDailyTop5(dateStr) {
  if (USE_SUPABASE) {
    const { getDailyTop5 } = require("./supabase");
    return getDailyTop5(dateStr);
  }
  if (USE_MONGO) {
    const { getDb } = require("./db");
    const db = await getDb();
    return db.collection("daily_top5").findOne({ date: dateStr });
  }
  return null;
}

async function setDailyTop5(dateStr, tweets) {
  if (USE_SUPABASE) {
    const { setDailyTop5 } = require("./supabase");
    return setDailyTop5(dateStr, tweets);
  }
  if (USE_MONGO) {
    const { getDb } = require("./db");
    const db = await getDb();
    return db
      .collection("daily_top5")
      .updateOne(
        { date: dateStr },
        { $set: { date: dateStr, tweets, computed_at: new Date() } },
        { upsert: true }
      );
  }
  // fixtures: no-op, API will compute on the fly
}

async function upsertManyTweets(tweets) {
  if (USE_SUPABASE) {
    const { upsertManyTweets } = require("./supabase");
    return upsertManyTweets(tweets);
  }
  if (USE_MONGO) {
    const { getDb } = require("./db");
    const db = await getDb();
    const col = db.collection("tweets");
    let inserted = 0;
    for (const t of tweets) {
      try {
        const r = await col.updateOne(
          { tweet_id: t.tweet_id || t.id },
          { $setOnInsert: t },
          { upsert: true }
        );
        if (r.upsertedCount > 0) inserted += 1;
      } catch (e) {
        if (e && e.code !== 11000) throw e;
      }
    }
    return { inserted };
  }
  return { inserted: 0 };
}

module.exports = {
  backend,
  getRecentTweets,
  getDailyTop5,
  setDailyTop5,
  upsertManyTweets,
};