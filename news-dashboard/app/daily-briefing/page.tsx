"use client";

import { useEffect, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import { timeAgo } from "@/lib/time";

type PublicMetrics = {
  like_count: number;
  retweet_count: number;
  reply_count: number;
  [key: string]: number;
};

type Tweet = {
  tweet_id: string;
  text: string;
  created_at: string;
  author_id: string;
  author_handle: string;
  author_name: string;
  public_metrics: PublicMetrics;
  lang: string;
  importance_score: number;
  url?: string | null;
};

type Top5Response = {
  date: string;
  tweets: Tweet[];
};

export default function DailyBriefingPage() {
  const tweetHref = (t: Tweet) => t.url || `https://twitter.com/i/web/status/${t.tweet_id}`;

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [tweets, setTweets] = useState<Tweet[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [date, setDate] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch("/api/top5", { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }
        const data: Top5Response = await res.json();
        if (cancelled) return;
        setDate(data.date ?? "");
        setTweets(Array.isArray(data.tweets) ? data.tweets : []);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "Unknown error";
        setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-briefing-bg text-white flex items-center justify-center">
        <p className="text-xl">Loading top stories…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-briefing-bg text-white flex items-center justify-center px-8">
        <p className="text-xl text-red-400">Error: {error}</p>
      </div>
    );
  }

  if (tweets.length === 0) {
    const backend =
      process.env.NEXT_PUBLIC_USE_SUPABASE === "1" ||
      process.env.USE_SUPABASE === "1"
        ? "supabase"
        : process.env.NEXT_PUBLIC_USE_TWITTER_FIXTURES === "1" ||
          process.env.USE_TWITTER_FIXTURES === "1"
        ? "fixtures"
        : "mongodb";
    const ingestCommand =
      backend === "supabase" ? "npm run seed:supabase" : "npm run ingest";

    return (
      <div className="min-h-screen bg-briefing-bg text-white flex items-center justify-center px-8">
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-8 max-w-2xl w-full text-center">
          <h2 className="text-xl font-semibold mb-3 text-yellow-200">
            No tweets in the database
          </h2>
          <p className="text-white/80 mb-4">
            The database is currently empty. To populate it with tweets, run
            the following command from the project root, then re-run the
            top-stories selection:
          </p>
          <code className="block bg-black/40 text-yellow-100 px-4 py-2 rounded font-mono text-sm mb-4">
            {ingestCommand}
          </code>
          <code className="block bg-black/40 text-yellow-100 px-4 py-2 rounded font-mono text-sm mb-4">
            npm run select-top5
          </code>
          <p className="text-white/70 text-sm">
            {backend === "supabase"
              ? "Detected backend: Supabase. The seed script will populate the database with tweets."
              : backend === "fixtures"
              ? "Detected backend: fixtures (demo mode). npm run ingest will load hardcoded fixture data."
              : "Detected backend: MongoDB. The ingest script fetches live tweets from the Twitter API."}
          </p>
        </div>
      </div>
    );
  }

  const total = tweets.length;
  const counter = `${activeIndex + 1} / ${total}`;

  return (
    <div className="min-h-screen bg-briefing-bg text-white flex flex-col">
      <style jsx global>{`
        .swiper-button-next,
        .swiper-button-prev {
          color: #ffffff;
        }
        .swiper-button-next::after,
        .swiper-button-prev::after {
          font-size: 28px;
          font-weight: 700;
        }
        .swiper-pagination-bullet {
          background: rgba(255, 255, 255, 0.4);
          opacity: 1;
        }
        .swiper-pagination-bullet-active {
          background: #ffffff;
        }
      `}</style>

      <header className="flex items-center justify-between px-8 py-4 border-b border-white/10">
        <h1 className="text-sm md:text-base font-medium tracking-wide">
          Daily Briefing — {date}
        </h1>
        <span className="text-sm md:text-base font-medium text-white/70">
          {counter}
        </span>
      </header>

      {process.env.NEXT_PUBLIC_USE_TWITTER_FIXTURES === "1" ||
      process.env.USE_TWITTER_FIXTURES === "1" ? (
        <div className="px-8 py-2 bg-yellow-500/20 border-b border-yellow-500/40 text-yellow-200 text-xs md:text-sm text-center">
          ⚠️ DEMO MODE — these are hardcoded fixtures, not real Twitter data.
        </div>
      ) : null}

      <main className="flex-1">
        <Swiper
          slidesPerView={1}
          spaceBetween={0}
          loop={true}
          autoplay={{ delay: 8000, disableOnInteraction: false }}
          onSlideChange={(s) => setActiveIndex(s.realIndex)}
          keyboard={true}
          pagination={{ clickable: true }}
          navigation={true}
          className="h-full"
        >
          {tweets.map((tweet) => (
            <SwiperSlide key={tweet.tweet_id}>
              <div className="h-full w-full bg-gradient-to-b from-briefing-card to-briefing-bg flex items-center">
                <div className="max-w-3xl mx-auto px-8 py-16 w-full">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://unavatar.io/twitter/${tweet.author_handle}`}
                      alt={tweet.author_name}
                      width={48}
                      height={48}
                      className="rounded-full"
                    />
                    <div className="flex flex-col">
                      <span className="text-briefing-accent font-medium">
                        @{tweet.author_handle ?? "unknown"}
                      </span>
                      <span className="text-white/80 text-sm">
                        {tweet.author_name}
                        <span className="text-white/40 text-sm"> · {timeAgo(tweet.created_at)}</span>
                      </span>
                    </div>
                  </div>

                  <p className="text-2xl md:text-3xl font-semibold leading-snug my-8 whitespace-pre-wrap">
                    {tweet.text}
                  </p>

                  <div className="flex flex-wrap gap-3">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/10 text-sm">
                      ❤️ {tweet.public_metrics.like_count}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/10 text-sm">
                      🔁 {tweet.public_metrics.retweet_count}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/10 text-sm">
                      💬 {tweet.public_metrics.reply_count}
                    </span>
                  </div>

                  <div className="mt-10">
                    <a
                      href={tweetHref(tweet)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-briefing-accent hover:underline"
                    >
                      Open on X →
                    </a>
                  </div>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </main>
    </div>
  );
}