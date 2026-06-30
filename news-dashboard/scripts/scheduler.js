// scripts/scheduler.js
// Local dev scheduler:
//   * run ingest every `intervalMinutes` (default 30)
//   * run select_top5 once at boot, then once a day at 00:05 UTC
require("dotenv").config({ path: ".env.local" });
const cron = require("node-cron");
const fs = require("fs");
const path = require("path");
const store = require("../lib/store");
const { runIngest } = require("./ingest");
const { runRssIngest } = require("./ingest_rss");
const { runSelectTop5, computeTop5ForDate, utcDateString } = require("./select_top5");

function loadIntervalMinutes() {
  try {
    const cfg = JSON.parse(
      fs.readFileSync(path.join(__dirname, "..", "config", "accounts.json"), "utf-8")
    );
    return Number(cfg.intervalMinutes) || 30;
  } catch {
    return 30;
  }
}

function toCronExpr(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "*/30 * * * *";
  // node-cron only supports 1..59 for "*/N" — handle larger intervals by hour.
  if (minutes < 60) return `*/${minutes} * * * *`;
  const hours = Math.max(1, Math.round(minutes / 60));
  return `0 */${hours} * * *`;
}

const inFlight = new Map();
async function runGuarded(name, fn) {
  if (inFlight.get(name)) {
    console.warn(`[scheduler] ${name} already running, skipping this tick`);
    return;
  }
  inFlight.set(name, true);
  try {
    await fn();
  } finally {
    inFlight.set(name, false);
  }
}

async function main() {
  // Process-level safety handlers — a single unhandled rejection or
  // uncaught exception would otherwise kill the cron loop permanently.
  // Each handler is wrapped in try/catch so it can never introduce new throws.
  try {
    process.on("uncaughtException", (err) => {
      try {
        console.error("[scheduler] uncaughtException:", err && err.stack ? err.stack : err);
        console.error("[scheduler] continuing to run; consider restarting if errors persist");
      } catch (_) {
        /* swallow */
      }
    });
  } catch (_) {
    /* swallow */
  }

  try {
    process.on("unhandledRejection", (reason) => {
      try {
        const msg = reason && reason.stack ? reason.stack : reason;
        console.error("[scheduler] unhandledRejection:", msg);
        console.error("[scheduler] continuing to run; consider restarting if errors persist");
      } catch (_) {
        /* swallow */
      }
    });
  } catch (_) {
    /* swallow */
  }

  try {
    process.on("SIGTERM", () => {
      try {
        console.log("[scheduler] received SIGTERM, shutting down cleanly");
      } catch (_) {
        /* swallow */
      }
      process.exit(0);
    });
  } catch (_) {
    /* swallow */
  }

  try {
    process.on("SIGINT", () => {
      try {
        console.log("[scheduler] received SIGINT, shutting down cleanly");
      } catch (_) {
        /* swallow */
      }
      process.exit(0);
    });
  } catch (_) {
    /* swallow */
  }

  // Log which backend is wired up so the operator sees what's actually active.
  // lib/store.js exports getBackend() / backend; fall back gracefully.
  let backend = "unknown";
  try {
    backend =
      (typeof store.getBackend === "function" && store.getBackend()) ||
      store.backend ||
      store.STORE_BACKEND ||
      (store.config && store.config.backend) ||
      "unknown";
  } catch (err) {
    console.error("[scheduler] failed to read backend from lib/store:", err.message);
  }
  console.log(`[scheduler] backend=${backend}`);

  const minutes = loadIntervalMinutes();
  const ingestExpr = toCronExpr(minutes);
  console.log(`[scheduler] ingest cron = "${ingestExpr}" (every ${minutes} min)`);

  // Run ingest immediately on boot, then on the cron.
  // runIngest internally routes to supabase/mongodb/fixtures based on env.
  runGuarded("ingest", () =>
    runIngest().catch((err) => console.error("[scheduler] ingest error:", err))
  );
  cron.schedule(ingestExpr, () => {
    runGuarded("ingest", () =>
      runIngest().catch((err) => console.error("[scheduler] ingest error:", err))
    );
  });

  // RSS ingest on a slower cadence so we keep traffic off the Twitter API.
  // Doesn't require any credentials — pulls public feeds from config/accounts.json.
  const rssExpr = "*/15 * * * *";
  console.log(`[scheduler] rss ingest cron = "${rssExpr}" (every 15 min)`);
  runGuarded("rss-ingest", () =>
    runRssIngest().catch((err) => console.error("[scheduler] rss-ingest error:", err))
  );
  cron.schedule(rssExpr, () => {
    runGuarded("rss-ingest", () =>
      runRssIngest().catch((err) => console.error("[scheduler] rss-ingest error:", err))
    );
  });

  // Daily top-5: at boot + at 00:05 UTC every day.
  // runSelectTop5 internally routes to supabase/mongodb/fixtures based on env.
  console.log("[scheduler] daily top-5 cron = \"5 0 * * *\" (00:05 UTC daily)");
  runGuarded("top5", () =>
    runSelectTop5().catch((err) => console.error("[scheduler] top5 error:", err))
  );
  cron.schedule("5 0 * * *", () => {
    runGuarded("top5", () =>
      computeTop5ForDate(utcDateString()).catch((err) =>
        console.error("[scheduler] top5 error:", err)
      )
    );
  });
}

main();