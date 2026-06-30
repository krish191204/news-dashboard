// lib/supabase.d.ts
// Ambient type declarations for lib/supabase.js.

import type { SupabaseClient } from "@supabase/supabase-js";
import { Tweet } from "./store";

declare module "./supabase" {
  // The concrete supabase-js client type. We don't expose its internals to
  // call sites — they only need `.from(...).select(...).limit(...)`.
  export function getSupabaseClient(): SupabaseClient;
  export function getRecentTweets(opts?: {
    since?: Date | string;
    limit?: number;
  }): Promise<Tweet[]>;
  export function upsertTweet(tweet: Tweet): Promise<void>;
  export function upsertManyTweets(
    tweets: Tweet[]
  ): Promise<{ inserted: number }>;
  export function getDailyTop5(
    dateStr: string
  ): Promise<{ date: string; tweets: Tweet[]; computed_at?: string } | null>;
  export function setDailyTop5(dateStr: string, tweets: Tweet[]): Promise<void>;
  export function cleanupOldTweets(): Promise<void>;
  export function rowToTweet(row: unknown): Tweet | null;
  export function buildRow(tweet: Tweet): Record<string, unknown>;
}
