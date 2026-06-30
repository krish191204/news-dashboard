// scripts/seed_supabase.js
// Writes the 10 fixture tweets directly into the Supabase `tweets` table.
// Used to prove the data layer round-trips end-to-end before real Twitter data
// is wired up. Run with: `node scripts/seed_supabase.js`
require("dotenv").config({ path: ".env.local" });
const { getAllTweets } = require("../lib/fixtures");
const { upsertManyTweets, setDailyTop5, getDailyTop5 } = require("../lib/supabase");
const { selectTop5 } = require("../lib/top5");

function utcDateString(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log("[seed_supabase] reading fixtures...");
  const fixtures = getAllTweets();

  // Mark every fixture as a seed row with a 24h expiry so the ranker
  // (lib/top5.js) can apply the is_seed penalty and the daily briefing can
  // clean them up after they expire. These fields are picked up automatically
  // by lib/supabase.js#buildRow when constructing the row payload.
  const seedExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  for (const fx of fixtures) {
    fx.is_seed = true;
    fx.seed_expires_at = seedExpiresAt;
  }
  console.log(
    `[seed_supabase] marking ${fixtures.length} fixtures with is_seed=true (expires in 24h)`
  );

  console.log(`[seed_supabase] upserting ${fixtures.length} tweets to Supabase...`);

  const result = await upsertManyTweets(fixtures);
  console.log(`[seed_supabase] inserted/updated: ${result.inserted}`);

  // Also compute & store today's top 5.
  const top5 = selectTop5(fixtures);
  await setDailyTop5(utcDateString(), top5);
  console.log(`[seed_supabase] daily_top5 stored for ${utcDateString()}`);

  const read = await getDailyTop5(utcDateString());
  console.log(
    `[seed_supabase] read-back: ${read ? read.tweets.length : 0} tweets in daily_top5`
  );

  console.log("[seed_supabase] done.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[seed_supabase] fatal:", err);
    process.exit(1);
  });