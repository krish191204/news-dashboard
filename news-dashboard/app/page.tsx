import Link from "next/link";
import { getRecentTweets } from "@/lib/store";
import { timeAgo } from "@/lib/time";

type PublicMetrics = {
  like_count: number;
  retweet_count: number;
  reply_count: number;
  quote_count?: number;
};

type Tweet = {
  tweet_id: string;
  text: string;
  created_at: Date | string | null;
  author_handle?: string;
  author_name?: string;
  public_metrics: PublicMetrics;
  lang?: string;
  url?: string | null;
  is_seed?: boolean;
  seed_expires_at?: string | null;
};

export const dynamic = "force-dynamic";

const BACKEND = process.env.USE_SUPABASE === "1"
  ? "supabase"
  : process.env.USE_TWITTER_FIXTURES === "1"
  ? "fixtures"
  : "mongodb";

async function getTweets(): Promise<Tweet[]> {
  try {
    const docs = await getRecentTweets({
      since: new Date(Date.now() - 24 * 60 * 60 * 1000),
      limit: 200,
    });
    return docs as unknown as Tweet[];
  } catch (err) {
    console.error("[home] getTweets failed:", err);
    return [];
  }
}

export default async function HomePage() {
  const tweets = await getTweets();

  return (
    <div>
      <header className="flex items-center justify-between p-6 pb-0">
        <h1 className="text-3xl font-bold">Today&apos;s News</h1>
        <div className="flex items-center gap-3">
          {process.env.NODE_ENV !== "production" &&
            (BACKEND === "supabase" || BACKEND === "fixtures") && (
              <form action="/api/seed?confirm=1" method="post" target="_self">
                <button
                  type="submit"
                  className="text-xs px-3 py-1.5 border border-white/20 rounded hover:bg-white/10"
                  title="Re-populate the database with fixture tweets (demo only)"
                >
                  ↻ Re-seed demo data
                </button>
              </form>
            )}
          <Link
            href="/daily-briefing"
            className="text-sm px-4 py-2 bg-briefing-accent text-black rounded-full hover:opacity-90"
          >
            View Daily Briefing →
          </Link>
        </div>
      </header>

      {BACKEND === "fixtures" && (
        <div className="mx-6 mt-4 px-4 py-2 rounded-md bg-yellow-500/20 border border-yellow-500/40 text-yellow-200 text-sm font-medium">
          ⚠️ DEMO MODE — tweets below are hardcoded fixtures, not real Twitter data. Set USE_TWITTER_FIXTURES=0 in .env.local and restart to use real data.
        </div>
      )}

      {tweets.length > 0 && (
        <div className="px-6 pt-6 text-white/50 text-xs">
          Last refreshed: {new Date().toLocaleString()} · {tweets.length} tweets from the last 24h
        </div>
      )}

      {tweets.length === 0 ? (
        <div className="p-6">
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-3 text-yellow-200">
              No tweets in the database
            </h2>
            <p className="text-white/80 mb-4">
              The database is currently empty. To populate it with tweets, run
              the following command from the project root:
            </p>
            <code className="block bg-black/40 text-yellow-100 px-4 py-2 rounded font-mono text-sm mb-4">
              {BACKEND === "supabase"
                ? "npm run seed:supabase"
                : "npm run ingest"}
            </code>
            {process.env.NODE_ENV !== "production" &&
              (BACKEND === "supabase" || BACKEND === "fixtures") && (
                <div className="mb-4">
                  <p className="text-white/70 text-sm mb-2">
                    Or click here:
                  </p>
                  <form action="/api/seed?confirm=1" method="post" target="_self">
                    <button
                      type="submit"
                      className="text-xs px-3 py-1.5 border border-white/20 rounded hover:bg-white/10"
                      title="Re-populate the database with fixture tweets (demo only)"
                    >
                      ↻ Re-seed demo data
                    </button>
                  </form>
                </div>
              )}
            <p className="text-white/70 text-sm">
              {BACKEND === "supabase"
                ? "Detected backend: Supabase. The seed script will populate the database with tweets."
                : BACKEND === "fixtures"
                ? "Detected backend: fixtures (demo mode). npm run ingest will load hardcoded fixture data."
                : "Detected backend: MongoDB. The ingest script fetches live tweets from the Twitter API."}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
          {tweets.map((tweet) => (
            <a
              key={tweet.tweet_id}
              href={tweet.url || `https://twitter.com/i/web/status/${tweet.tweet_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-4 bg-briefing-card rounded-lg hover:bg-white/10 transition"
            >
              <p className="text-briefing-accent font-medium mb-1 flex items-center">
                @{tweet.author_handle ?? "unknown"}
                {tweet.tweet_id?.startsWith("rss:") && (
                  <span className="bg-blue-500/20 text-blue-200 text-[10px] px-1.5 py-0.5 rounded ml-2 font-normal">
                    RSS
                  </span>
                )}
              </p>
              <p className="text-white/50 text-xs mb-2">{timeAgo(tweet.created_at)}</p>
              <p className="text-white/90 line-clamp-3 mb-3">{tweet.text}</p>
              <div className="flex gap-4 text-sm text-white/60">
                <span>❤️ {tweet.public_metrics.like_count}</span>
                <span>🔁 {tweet.public_metrics.retweet_count}</span>
                <span>💬 {tweet.public_metrics.reply_count}</span>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}