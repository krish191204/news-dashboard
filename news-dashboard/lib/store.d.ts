// lib/store.d.ts
// Ambient type declarations for the plain-JS modules under lib/. With
// `allowJs: true` and no `checkJs`, the .js files don't contribute types on
// their own, so route handlers + app components can't infer the shape of
// `getRecentTweets` etc. without this file.
//
// Shared "Tweet" shape used by both the API and the frontend:

export type PublicMetrics = {
  like_count: number;
  retweet_count: number;
  reply_count: number;
  quote_count?: number;
  [key: string]: number | undefined;
};

export type Tweet = {
  tweet_id: string;
  text: string;
  created_at: Date | string | null;
  author_id?: string;
  author_handle?: string | null;
  author_name?: string | null;
  public_metrics: PublicMetrics;
  possibly_sensitive?: boolean;
  lang?: string;
  url?: string | null;
  is_seed?: boolean;
  seed_expires_at?: string | null;
  importance_score?: number;
};

declare module "./store" {
  import { Tweet } from "./store";
  export function backend(): "supabase" | "mongodb" | "fixtures" | "none";
  export function getRecentTweets(opts?: {
    since?: Date | string;
    limit?: number;
  }): Promise<Tweet[]>;
  export function getDailyTop5(
    dateStr: string
  ): Promise<{ date: string; tweets: Tweet[]; computed_at?: string } | null>;
  export function setDailyTop5(dateStr: string, tweets: Tweet[]): Promise<void>;
  export function upsertManyTweets(
    tweets: Tweet[]
  ): Promise<{ inserted: number }>;
}
