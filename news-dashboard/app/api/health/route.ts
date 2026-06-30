import { NextResponse } from "next/server";
import { backend } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type BackendKind = "supabase" | "mongodb" | "fixtures" | "none";

type EnvFlags = {
  SUPABASE_URL_set: boolean;
  SUPABASE_SECRET_KEY_set: boolean;
  SUPABASE_PUBLISHABLE_KEY_set: boolean;
  MONGODB_URI_set: boolean;
  TWITTER_BEARER_TOKEN_set: boolean;
  USE_SUPABASE: boolean;
  USE_TWITTER_FIXTURES: boolean;
};

type DatabaseState = {
  reachable: boolean;
  tweets_count: number | null;
  daily_top5_count: number | null;
  today_record_present: boolean;
  today_tweet_count: number | null;
  error: string | null;
};

type HealthResponse = {
  ok: boolean;
  backend: BackendKind;
  env: EnvFlags;
  database: DatabaseState;
};

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildEnvFlags(): EnvFlags {
  return {
    SUPABASE_URL_set: !!process.env.SUPABASE_URL,
    SUPABASE_SECRET_KEY_set: !!process.env.SUPABASE_SECRET_KEY,
    SUPABASE_PUBLISHABLE_KEY_set: !!process.env.SUPABASE_PUBLISHABLE_KEY,
    MONGODB_URI_set: !!process.env.MONGODB_URI,
    TWITTER_BEARER_TOKEN_set: !!process.env.TWITTER_BEARER_TOKEN,
    USE_SUPABASE: process.env.USE_SUPABASE === "1",
    USE_TWITTER_FIXTURES: process.env.USE_TWITTER_FIXTURES === "1",
  };
}

async function probeDatabase(kind: BackendKind): Promise<DatabaseState> {
  const empty: DatabaseState = {
    reachable: false,
    tweets_count: null,
    daily_top5_count: null,
    today_record_present: false,
    today_tweet_count: null,
    error: null,
  };

  if (kind === "fixtures" || kind === "none") {
    return empty;
  }

  try {
    if (kind === "supabase") {
      const { getSupabaseClient } = await import("@/lib/supabase");
      const supabase = getSupabaseClient();

      const today = todayDateStr();
      const sinceIso = new Date(
        Date.now() - 24 * 60 * 60 * 1000
      ).toISOString();

      // `count: "exact"` with a small limit — the .count property is populated
      // from PostgREST's Content-Range header. We avoid `head: true` here
      // because in some supabase-js versions the unfiltered `head` count is
      // capped at the default page size instead of the total.
      const tweetsCountRes = await supabase
        .from("tweets")
        .select("tweet_id", { count: "exact" })
        .limit(1);

      const top5CountRes = await supabase
        .from("daily_top5")
        .select("date", { count: "exact" })
        .limit(1);

      const todayRes = await supabase
        .from("daily_top5")
        .select("date")
        .eq("date", today)
        .maybeSingle();

      const todayTweetsRes = await supabase
        .from("tweets")
        .select("tweet_id", { count: "exact" })
        .gte("created_at", sinceIso)
        .limit(1);

      if (tweetsCountRes.error) {
        throw new Error(tweetsCountRes.error.message);
      }
      if (top5CountRes.error) {
        throw new Error(top5CountRes.error.message);
      }
      if (todayRes.error) {
        throw new Error(todayRes.error.message);
      }
      if (todayTweetsRes.error) {
        throw new Error(todayTweetsRes.error.message);
      }

      return {
        reachable: true,
        tweets_count: tweetsCountRes.count ?? null,
        daily_top5_count: top5CountRes.count ?? null,
        today_record_present: !!todayRes.data,
        today_tweet_count: todayTweetsRes.count ?? null,
        error: null,
      };
    }

    if (kind === "mongodb") {
      const { getDb } = await import("@/lib/db");
      const db = await getDb();

      const today = todayDateStr();
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [tweetsCount, top5Count, todayRecord, todayTweetCount] =
        await Promise.all([
          db.collection("tweets").countDocuments({}),
          db.collection("daily_top5").countDocuments({}),
          db.collection("daily_top5").countDocuments({ date: today }),
          db.collection("tweets").countDocuments({
            created_at: { $gte: since },
          }),
        ]);

      return {
        reachable: true,
        tweets_count: tweetsCount,
        daily_top5_count: top5Count,
        today_record_present: todayRecord > 0,
        today_tweet_count: todayTweetCount,
        error: null,
      };
    }

    return empty;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown DB probe error";
    return {
      reachable: false,
      tweets_count: null,
      daily_top5_count: null,
      today_record_present: false,
      today_tweet_count: null,
      error: message,
    };
  }
}

export async function GET(): Promise<NextResponse<HealthResponse>> {
  const kind = backend() as BackendKind;
  const database = await probeDatabase(kind);
  const ok = database.reachable || kind === "fixtures" || kind === "none";

  const body: HealthResponse = {
    ok,
    backend: kind,
    env: buildEnvFlags(),
    database,
  };

  return NextResponse.json(body);
}
