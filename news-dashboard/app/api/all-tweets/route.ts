import { NextResponse } from "next/server";
import { backend, getRecentTweets } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const tweets = await getRecentTweets({
      since: new Date(Date.now() - 24 * 60 * 60 * 1000),
      limit: 200,
    });
    return NextResponse.json({
      tweets,
      count: tweets.length,
      fetched_at: new Date().toISOString(),
      backend: backend(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}