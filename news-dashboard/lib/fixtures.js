// lib/fixtures.js
// Used when USE_TWITTER_FIXTURES=1 is set in the environment.
// Returns realistic-looking tweets + a pre-computed top 5 so the dashboard
// renders end-to-end without needing the Twitter API or MongoDB Atlas.
//
// NOTE: These are DEMO fixtures — the synthesized "engagement" numbers below
// are made up. The home grid shows a "DEMO MODE" banner so the user can't
// mistake them for real news. The ranker (`lib/top5.js`) tags these rows with
// `is_seed: true` so they get a penalty in scoring and won't permanently
// dominate the daily briefing if real data starts flowing.
const NOW = () => new Date();
const ISO = (offsetHours) =>
  new Date(Date.now() - offsetHours * 60 * 60 * 1000).toISOString();

const FIXTURES = [
  {
    tweet_id: "1800000000000000001",
    text: "BREAKING: Federal Reserve signals potential rate cut in upcoming meeting amid cooling inflation data.",
    author_id: "428333",
    author_handle: "Reuters",
    author_name: "Reuters",
    public_metrics: { like_count: 12400, retweet_count: 6300, reply_count: 1820, quote_count: 940 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 1,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000002",
    text: "ECB holds rates steady as eurozone growth surprises to the upside in Q4.",
    author_id: "428333",
    author_handle: "Reuters",
    author_name: "Reuters",
    public_metrics: { like_count: 4200, retweet_count: 1900, reply_count: 380, quote_count: 120 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 4,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000003",
    text: "Breaking: Major diplomatic breakthrough as two nations agree to historic peace accord after years of talks.",
    author_id: "44196397",
    author_handle: "BBCBreaking",
    author_name: "BBC Breaking News",
    public_metrics: { like_count: 28900, retweet_count: 14200, reply_count: 4100, quote_count: 2200 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 2,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000004",
    text: "Storm system expected to bring heavy rainfall and potential flooding to the Gulf Coast this weekend.",
    author_id: "44196397",
    author_handle: "BBCBreaking",
    author_name: "BBC Breaking News",
    public_metrics: { like_count: 1850, retweet_count: 920, reply_count: 210, quote_count: 60 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 6,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000005",
    text: "Tech giant unveils new AI chip, claiming 4x performance improvement over previous generation.",
    author_id: "34713362",
    author_handle: "WSJ",
    author_name: "The Wall Street Journal",
    public_metrics: { like_count: 9800, retweet_count: 4200, reply_count: 2300, quote_count: 510 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 3,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000006",
    text: "Markets close mixed as investors digest latest corporate earnings and economic data.",
    author_id: "34713362",
    author_handle: "WSJ",
    author_name: "The Wall Street Journal",
    public_metrics: { like_count: 1200, retweet_count: 410, reply_count: 95, quote_count: 30 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 12,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000007",
    text: "Supreme Court agrees to hear major case on digital privacy that could reshape online regulation.",
    author_id: "759251",
    author_handle: "CNN",
    author_name: "CNN",
    public_metrics: { like_count: 7200, retweet_count: 3100, reply_count: 1400, quote_count: 380 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 5,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000008",
    text: "Wildfire evacuation orders expanded as crews battle fast-moving blaze in northern California.",
    author_id: "759251",
    author_handle: "CNN",
    author_name: "CNN",
    public_metrics: { like_count: 3400, retweet_count: 2100, reply_count: 480, quote_count: 90 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 7,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000009",
    text: "Climate summit concludes with landmark agreement on methane reduction targets signed by 80+ nations.",
    author_id: "902334941008539648",
    author_handle: "QuickTake",
    author_name: "Bloomberg Quicktake",
    public_metrics: { like_count: 5400, retweet_count: 2700, reply_count: 690, quote_count: 220 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 8,
    is_seed: true,
  },
  {
    tweet_id: "1800000000000000010",
    text: "Shipping industry faces new emissions rules as international maritime body approves stricter standards.",
    author_id: "902334941008539648",
    author_handle: "QuickTake",
    author_name: "Bloomberg Quicktake",
    public_metrics: { like_count: 980, retweet_count: 410, reply_count: 72, quote_count: 28 },
    possibly_sensitive: false,
    lang: "en",
    hours_ago: 14,
    is_seed: true,
  },
];

function toApiShape(t) {
  const { hours_ago, ...rest } = t;
  return {
    ...rest,
    created_at: ISO(hours_ago),
  };
}

function getAllTweets() {
  return FIXTURES.map(toApiShape);
}

// Use the shared ranker so fixture-mode demo top-5 matches what the live
// pipeline would produce (modulo the seed penalty).
const { selectTop5 } = require("./top5");

function getTop5() {
  return selectTop5(getAllTweets());
}

function getTodayUtc() {
  return new Date().toISOString().slice(0, 10);
}

module.exports = { getAllTweets, getTop5, getTodayUtc };
