// scripts/smoke_test.js
// End-to-end smoke test for the news-dashboard data layer.
// Exercises backend detection, write/read round-trip, top-5 selection, and shape checks.

require("dotenv").config({ path: ".env.local" });

const {
  backend,
  getRecentTweets,
  getDailyTop5,
  setDailyTop5,
  upsertManyTweets,
} = require("../lib/store");
const { selectTop5 } = require("../lib/top5");
const { getAllTweets } = require("../lib/fixtures");

function assert(cond, label) {
  if (!cond) {
    throw new Error("FAIL: " + label);
  }
  console.log("✓ " + label);
}

const SMOKE_TWEET = {
  tweet_id: "smoke-test-1",
  text: "smoke test",
  created_at: new Date().toISOString(),
  author_id: "smoke",
  author_handle: "smoke",
  author_name: "Smoke Test",
  public_metrics: {
    like_count: 0,
    retweet_count: 0,
    reply_count: 0,
    quote_count: 0,
  },
  possibly_sensitive: false,
  lang: "en",
};

async function runSmokeTest() {
  // a. backend is configured
  assert(backend() !== "none", "backend is configured");
  console.log(`backend: ${backend()}`);

  // b. write/read round-trip (skip on fixtures)
  if (backend() === "fixtures") {
    console.log("SKIP: write/read round-trip (fixtures backend is read-only)");
  } else {
    await upsertManyTweets([SMOKE_TWEET]);
    const tweets = await getRecentTweets({ limit: 500 });
    const found = Array.isArray(tweets)
      ? tweets.find((t) => (t.tweet_id || t.id) === SMOKE_TWEET.tweet_id)
      : null;
    assert(!!found, "smoke tweet written and re-read");
  }

  // c. selectTop5 returns exactly 5, sorted by importance_score desc
  const tweetsForTop5 =
    backend() === "fixtures" ? getAllTweets() : await getRecentTweets({ limit: 500 });
  const top5 = selectTop5(tweetsForTop5);
  assert(top5.length === 5, `selectTop5 returns 5 items (got ${top5.length})`);
  for (let i = 1; i < top5.length; i++) {
    if (top5[i - 1].importance_score < top5[i].importance_score) {
      throw new Error(
        `FAIL: top5 not sorted desc at index ${i} (${top5[i - 1].importance_score} < ${top5[i].importance_score})`
      );
    }
  }
  console.log("✓ top5 sorted by importance_score desc");

  // d. expected fields on every item
  for (const item of top5) {
    assert(typeof item.tweet_id !== "undefined", `top5 item has tweet_id`);
    assert(typeof item.text !== "undefined", `top5 item has text`);
    assert(
      typeof item.importance_score === "number" && item.importance_score > 0,
      `top5 item has importance_score > 0 (got ${item.importance_score})`
    );
  }

  // e. first >= last
  assert(
    top5[0].importance_score >= top5[top5.length - 1].importance_score,
    `first importance_score (${top5[0].importance_score}) >= last (${top5[top5.length - 1].importance_score})`
  );

  console.log("SMOKE TEST PASSED");
}

if (require.main === module) {
  runSmokeTest().then(
    () => process.exit(0),
    (err) => {
      console.error(err && err.message ? err.message : err);
      process.exit(1);
    }
  );
}

module.exports = { runSmokeTest };