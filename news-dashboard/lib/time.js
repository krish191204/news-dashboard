// Returns 'unknown' for null/invalid input rather than '18258d ago' (epoch fallback).
//
// Shared time-ago helper for the news dashboard.
//
// `timeAgo` accepts an ISO 8601 string or a Date and returns a short,
// human-readable relative timestamp such as "just now", "12m ago",
// "3h ago", or "5d ago". It uses the local clock (Date.now()) as the
// reference point, so it is only meaningful for recently-created
// records (within roughly the last 30 days). For anything older, the
// caller should render an absolute date instead.

export function timeAgo(iso) {
  if (iso === null || iso === undefined || iso === "") return "unknown";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "unknown";
  const diffMs = Date.now() - d.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}