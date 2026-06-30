// scripts/select_top5.js
// Pull every tweet from the last 24 hours, score them, keep the top 5,
// and store them in `daily_top5` keyed by UTC date (YYYY-MM-DD).
// Works against whichever backend is active (Supabase / MongoDB / fixtures)
// via lib/store.js.
require("dotenv").config({ path: ".env.local" });

const {
  getRecentTweets,
  setDailyTop5,
  getDailyTop5,
  backend,
} = require("../lib/store");
const { selectTop5 } = require("../lib/top5");
const { getAllTweets } = require("../lib/fixtures");

console.log(`[select_top5] backend=${backend()}`);

function utcDateString(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

async function computeTop5ForDate(dateStr) {
  // Pull tweets from the last 24h via the active backend. When the backend
  // is `fixtures`, getAllTweets() returns the canned set (with created_at
  // already as ISO strings), so defensive normalization below is still safe.
  let since;
  let tweets;
  if (backend() === "fixtures") {
    since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    tweets = getAllTweets();
  } else {
    since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    tweets = await getRecentTweets({ since, limit: 500 });
  }

  // Defensive: normalize created_at to ISO string regardless of backend.
  const shaped = tweets.map((t) => ({
    ...t,
    created_at:
      t.created_at instanceof Date
        ? t.created_at.toISOString()
        : t.created_at,
  }));

  const top = selectTop5(shaped);

  // Persist via the active backend (no-op when backend === 'fixtures').
  await setDailyTop5(dateStr, top);

  console.log(
    `[select_top5] ${dateStr}: considered ${shaped.length}, kept ${top.length}`
  );

  return {
    date: dateStr,
    considered: shaped.length,
    kept: top.length,
    tweets: top,
  };
}

async function runSelectTop5() {
  const today = utcDateString();
  return computeTop5ForDate(today);
}

if (require.main === module) {
  runSelectTop5()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[select_top5] fatal:", err);
      process.exit(1);
    });
}

module.exports = {
  runSelectTop5,
  computeTop5ForDate,
  utcDateString,
  // Re-export helpers so scheduler.js can keep using a single import site
  // if it ever needs them.
  getDailyTop5,
};
