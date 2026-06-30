import { NextResponse } from "next/server";
import { backend, getDailyTop5, getRecentTweets, setDailyTop5 } from "@/lib/store";
import { selectTop5 } from "@/lib/top5";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CacheValue = {
  date: string;
  tweets: any[];
  computedAt: string | null;
  backend: string;
};
let cache: {
  key: string | null;
  expiresAt: number;
  value: CacheValue | null;
} = { key: null, expiresAt: 0, value: null };

function getTodayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Recompute top 5 from the last 24h of tweets and write to cache.
 * Always recomputes on every request to avoid serving stale importance_score
 * values that drift with time. Cache is write-only, not read.
 */
async function recomputeAndCache(today: string) {
  const recent = await getRecentTweets({
    since: new Date(Date.now() - 24 * 60 * 60 * 1000),
    limit: 500,
  });
  const shaped = recent.map((t) => ({
    ...t,
    created_at:
      t.created_at instanceof Date
        ? t.created_at.toISOString()
        : t.created_at,
  }));
  const top = selectTop5(shaped);
  const computedAt = new Date().toISOString();
  const useFixtures = backend() === "fixtures";
  if (!useFixtures) {
    await setDailyTop5(today, top);
  }
  return { top, computedAt };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const today = getTodayUtc();
    const targetDate = date || today;

    // Historical date query: read from cache only, never recompute.
    if (date && date !== today) {
      if (cache.key === targetDate && Date.now() < cache.expiresAt) {
        return NextResponse.json({ ...cache.value, cached: true });
      }
      const stored = await getDailyTop5(targetDate);
      const value = stored && Array.isArray(stored.tweets) && stored.tweets.length > 0
        ? {
            date: targetDate,
            tweets: stored.tweets,
            computedAt: stored.computed_at || null,
            backend: backend(),
          }
        : {
            date: targetDate,
            tweets: [],
            computedAt: null,
            backend: backend(),
          };
      cache = { key: targetDate, expiresAt: Date.now() + 60_000, value };
      return NextResponse.json({ ...value, cached: false });
    }

    // Today (or no date): always recompute from current data, then cache.
    if (cache.key === today && Date.now() < cache.expiresAt) {
      return NextResponse.json({ ...cache.value, cached: true });
    }
    const { top, computedAt } = await recomputeAndCache(today);
    const value = {
      date: today,
      tweets: top,
      computedAt,
      backend: backend(),
    };
    cache = { key: today, expiresAt: Date.now() + 30_000, value };
    return NextResponse.json({ ...value, cached: false });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}