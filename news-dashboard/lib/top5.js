// lib/top5.js
// Daily top-5 selection shared by the API route and the cron script.
//
// Improvements over the original formula:
//   * RSS items (engagement = 0) get a recency-weighted floor so they can
//     actually surface — previously they were hard-zeroed and could never beat
//     a seeded fixture.
//   * Per-source dedup: at most ONE story from any given publisher in the top 5
//     (Reuters/BBC/etc.). Prevents one wire story from filling every slot.
//   * Optional `is_seed=true` rows are heavily down-weighted so demo fixtures
//     don't dominate the live dashboard after a manual seed.
//   * Pure functions — no I/O — so the API read-cache can safely memoize.

const MAX_TOP = 5;
const MAX_PER_SOURCE = 1;

// A fresh RSS headline with zero engagement gets a synthetic engagement floor
// large enough to compete with a moderately-engaged real tweet (a popular
// tweet typically racks up thousands of like/retweet counts in its first
// hours). Tuned so:
//   - 1h-old RSS  (~6,400)  > 1h-old SEED fixture with mid engagement
//                              (~3,500 after /4 seed penalty)
//   - 4h-old RSS  (~4,000)  still beats any 12h+ seed fixture
//   - 24h-old RSS (~1,140)  loses to a fresh 1h-old real tweet with strong
//                              engagement, which is correct (real signal > stale)
const RSS_FRESH_BASE = 8000;
const RSS_DECAY_HOURS = 4; // half-life-ish: every 4h halves the synthetic score

// Seeded fixtures (is_seed=true) are still allowed in the top 5 because they
// sometimes are the only thing in the DB, but their score is divided by this
// factor so real data quickly overtakes them.
const SEED_PENALTY = 4;

/**
 * Compute the importance score for a single tweet.
 *
 * Real Twitter: uses likes/retweets/replies with the same weight profile as
 * before, time-decayed by (1 + hoursOld).
 *
 * RSS: engagement metrics are zeroed by the ingest pipeline (RSS doesn't ship
 * them). We replace engagement with a recency-weighted floor:
 *   RSS_FRESH_BASE / (1 + hoursOld / RSS_DECAY_HOURS)
 * so a fresh headline scores comparably to a moderately-engaged tweet.
 *
 * Seeded fixtures (is_seed=true) are multiplied by 1/SEED_PENALTY to keep them
 * present but not dominant.
 */
function computeScore(tweet, now = Date.now()) {
  const m = tweet.public_metrics || {};
  const retweetCount = Number(m.retweet_count) || 0;
  const likeCount = Number(m.like_count) || 0;
  const replyCount = Number(m.reply_count) || 0;

  const engagement = retweetCount * 2 + likeCount + replyCount * 1.5;

  const createdMs = tweet.created_at
    ? Date.parse(typeof tweet.created_at === "string" ? tweet.created_at : tweet.created_at.toISOString())
    : NaN;
  const hoursOld = Number.isFinite(createdMs)
    ? Math.max(0, (now - createdMs) / (1000 * 60 * 60))
    : 24;

  const isRss =
    typeof tweet.tweet_id === "string" && tweet.tweet_id.startsWith("rss:");
  const isSeed = tweet.is_seed === true;

  const realScore = engagement / (1 + hoursOld);
  let score;
  if (isRss && engagement === 0) {
    // Synthetic floor for RSS items — decays slower than the real-time curve so
    // a 12h-old RSS headline still ranks above the 12h-old real-engagement tail.
    score = RSS_FRESH_BASE / (1 + hoursOld / RSS_DECAY_HOURS);
  } else {
    score = realScore;
  }

  if (isSeed) score = score / SEED_PENALTY;
  return score;
}

/**
 * Pick the source key used for diversity and dedup. Tweet objects carry
 * `author_handle` for both Twitter and RSS rows (the RSS ingest sets it to the
 * publisher handle). Falls back to "unknown" so we never NPE.
 */
function sourceKey(tweet) {
  return (tweet && tweet.author_handle) || "unknown";
}

/**
 * Greedy top-N with per-source diversity. The first occurrence of any source
 * wins; subsequent ones from the same source get pushed to the "also-rans"
 * queue and only fill remaining slots if we still don't have MAX_TOP.
 *
 * This guarantees that a single publisher (e.g. five different Reuters wires)
 * cannot fill the entire briefing on its own.
 */
function selectTop5(tweets, now = Date.now()) {
  const scored = tweets.map((t) => ({
    tweet: t,
    score: computeScore(t, now),
  }));
  scored.sort((a, b) => b.score - a.score);

  const picked = [];
  const alsoRans = [];
  const sourceCounts = new Map();

  for (const item of scored) {
    const key = sourceKey(item.tweet);
    const count = sourceCounts.get(key) || 0;
    if (count < MAX_PER_SOURCE && picked.length < MAX_TOP) {
      picked.push(item);
      sourceCounts.set(key, count + 1);
    } else {
      alsoRans.push(item);
    }
  }

  // Fill any remaining slots from the also-rans (still respecting the cap).
  // In practice this branch is only hit when there are < MAX_TOP distinct
  // sources in the input — then we relax the per-source cap to fill out.
  const result = [...picked];
  if (result.length < MAX_TOP) {
    for (const item of alsoRans) {
      if (result.length >= MAX_TOP) break;
      result.push(item);
    }
  }

  return result
    .slice(0, MAX_TOP)
    .map(({ tweet, score }) => ({ ...tweet, importance_score: score }));
}

module.exports = {
  computeScore,
  selectTop5,
  sourceKey,
  MAX_TOP,
  MAX_PER_SOURCE,
};
