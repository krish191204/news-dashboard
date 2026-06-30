// scripts/ingest_rss.js
// Fetch the latest items from each RSS feed in config/accounts.json and upsert
// them via lib/store.js in the same canonical Tweet shape that the Twitter
// ingest produces. This path requires NO Twitter credentials — the public RSS
// feeds are unauthenticated.
require("dotenv").config({ path: ".env.local" });
const fs = require("fs");
const path = require("path");
const Parser = require("rss-parser");
const store = require("../lib/store");

const PER_SOURCE_LIMIT = 10;

const parser = new Parser({
  timeout: 15000,
  headers: { "User-Agent": "news-dashboard-rss/1.0" },
});

function loadConfig() {
  const cfgPath = path.join(__dirname, "..", "config", "accounts.json");
  const raw = fs.readFileSync(cfgPath, "utf-8");
  return JSON.parse(raw);
}

function stripHtml(s) {
  if (!s) return "";
  return String(s)
    .replace(/<[^>]*>/g, "") // strip tags
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Convert a single RSS item + the source it came from into the canonical Tweet
 * shape used by the rest of the pipeline (Supabase schema, top-5 scorer,
 * dashboard, daily briefing).
 */
function toCanonicalTweet(item, source) {
  const title = stripHtml(item.title || "");
  const body = stripHtml(item.contentSnippet || item.content || "");
  const text = body ? `${title}\n\n${body}` : title;

  const guid = item.guid || item.link || `${source.handle}:${item.isoDate || item.pubDate || ""}`;
  // Preserve the original article link so the dashboard can send users to the
  // real source URL instead of a synthesized twitter.com/.../status/<rss-id>
  // URL that would 404.
  return {
    tweet_id: `rss:${source.handle}:${guid}`,
    text,
    created_at: new Date(item.isoDate || item.pubDate || Date.now()).toISOString(),
    author_id: `rss:${source.handle}`,
    author_handle: source.handle,
    author_name: source.name || source.handle,
    public_metrics: {
      like_count: 0,
      retweet_count: 0,
      reply_count: 0,
      quote_count: 0,
    },
    possibly_sensitive: false,
    lang: "en",
    url: item.link || null,
  };
}

async function ingestSource(source) {
  const feed = await parser.parseURL(source.url);
  const items = (feed.items || []).slice(0, PER_SOURCE_LIMIT);
  const canonical = items
    .filter((it) => !!(it.title || it.content || it.contentSnippet || it.link))
    .map((it) => toCanonicalTweet(it, source));

  let res = { inserted: 0 };
  try {
    res = await store.upsertManyTweets(canonical);
  } catch (err) {
    // Surface the upsert error but don't let it fail the whole run.
    console.error(`[rss-ingest] upsert failed for @${source.handle}: ${err.message}`);
  }

  return { seen: items.length, kept: canonical.length, inserted: (res && res.inserted) || 0 };
}

async function runRssIngest() {
  const startedAt = new Date();
  console.log(`[rss-ingest] starting at ${startedAt.toISOString()}`);

  const cfg = loadConfig();
  const sources = Array.isArray(cfg.rss) ? cfg.rss : [];
  if (sources.length === 0) {
    console.warn("[rss-ingest] no RSS sources defined in config/accounts.json");
  }

  let totalSeen = 0;
  let totalInserted = 0;
  let errorCount = 0;

  for (const source of sources) {
    try {
      const { seen, kept, inserted } = await ingestSource(source);
      totalSeen += seen;
      totalInserted += inserted;
      console.log(
        `[rss-ingest] @${source.handle} — fetched ${seen} items, kept ${kept}`
      );
    } catch (err) {
      errorCount += 1;
      console.error(
        `[rss-ingest] failed for @${source.handle} (${source.url}): ${err.message}`
      );
    }
  }

  console.log(
    `[rss-ingest] done. seen=${totalSeen} inserted=${totalInserted} errors=${errorCount}`
  );
  return { seen: totalSeen, inserted: totalInserted, errors: errorCount };
}

if (require.main === module) {
  runRssIngest()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[rss-ingest] fatal:", err);
      process.exit(1);
    });
}

module.exports = { runRssIngest, toCanonicalTweet };
