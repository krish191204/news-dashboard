import { NextResponse } from "next/server";
import { getAllTweets } from "@/lib/fixtures";
import { upsertManyTweets, setDailyTop5, backend } from "@/lib/store";
import { selectTop5 } from "@/lib/top5";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getTodayUtc() {
  return new Date().toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const confirm = searchParams.get("confirm");
    if (confirm !== "1") {
      return NextResponse.json(
        { error: "Missing ?confirm=1. POST /api/seed?confirm=1 to re-seed fixtures." },
        { status: 400 }
      );
    }

    const fixtures = getAllTweets();
    const result = await upsertManyTweets(fixtures);

    const top5 = selectTop5(fixtures);
    const today = getTodayUtc();
    await setDailyTop5(today, top5);

    return NextResponse.json({
      ok: true,
      inserted: result.inserted,
      top5_count: top5.length,
      backend: backend(),
      date: today,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}