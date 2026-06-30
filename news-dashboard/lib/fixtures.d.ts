// lib/fixtures.d.ts
// Ambient type declarations for lib/fixtures.js.

import { Tweet } from "./store";

declare module "./fixtures" {
  export function getAllTweets(): Tweet[];
  export function getTop5(): Tweet[];
  export function getTodayUtc(): string;
}
