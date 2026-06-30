// lib/twitter.js
// Thin wrapper around the Twitter API v2 user-tweets endpoint.
// Adds: bearer-token auth, basic rate-limit handling (429 retry), and a single
// network helper that all callers can share.
const BEARER = process.env.TWITTER_BEARER_TOKEN;
if (!BEARER) {
  // Don't throw on import — Next.js may import this file before .env.local is
  // loaded in some setups. Throw at call time instead.
}

const BASE = "https://api.twitter.com/2";

function authHeader() {
  if (!BEARER) {
    throw new Error(
      "[twitter] TWITTER_BEARER_TOKEN is not set. Create a .env.local file at the project root."
    );
  }
  return { Authorization: `Bearer ${BEARER}` };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Fetch the latest tweets for a single user.
 * @param {string} userId Twitter user ID (numeric string)
 * @param {number} maxResults 5..100; default 10 per the spec
 * @returns {Promise<Array>} raw tweet objects from the API
 */
async function fetchUserTweets(userId, maxResults = 10) {
  const url = new URL(`${BASE}/users/${userId}/tweets`);
  url.searchParams.set("max_results", String(Math.max(5, Math.min(100, maxResults))));
  url.searchParams.set("exclude", "retweets,replies");
  url.searchParams.set(
    "tweet.fields",
    "public_metrics,created_at,possibly_sensitive,lang,author_id"
  );

  let attempt = 0;
  // Up to 5 retries on 429 with exponential backoff.
  while (true) {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { ...authHeader(), "User-Agent": "news-dashboard/1.0" },
    });

    if (res.status === 429) {
      attempt += 1;
      if (attempt > 5) {
        const body = await res.text();
        throw new Error(`[twitter] rate limited after 5 retries: ${body}`);
      }
      const wait = 15_000 * attempt; // 15s, 30s, 45s, 60s, 75s
      console.warn(
        `[twitter] 429 for user ${userId} — sleeping ${wait / 1000}s (attempt ${attempt}/5)`
      );
      await sleep(wait);
      continue;
    }

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`[twitter] HTTP ${res.status} for user ${userId}: ${body}`);
    }

    const json = await res.json();
    return Array.isArray(json.data) ? json.data : [];
  }
}

module.exports = { fetchUserTweets };
