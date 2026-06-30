// lib/db.js
// Cached MongoDB connection (global singleton).
// Reuses the connection across hot-reloads in dev and across serverless invocations.
const { MongoClient } = require("mongodb");

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error(
    "[db] MONGODB_URI is not set. Create a .env.local file at the project root."
  );
}

const DB_NAME = "news_dashboard";
const TTL_SECONDS = 60 * 60 * 48; // 48 hours

let clientPromise = null;
let indexesEnsured = false;

async function ensureIndexes(db) {
  if (indexesEnsured) return;
  const tweets = db.collection("tweets");
  // Unique on tweet_id so the same tweet is never inserted twice.
  await tweets.createIndex({ tweet_id: 1 }, { unique: true });
  // TTL index — automatically deletes documents 48 hours after created_at.
  await tweets.createIndex(
    { created_at: 1 },
    { expireAfterSeconds: TTL_SECONDS }
  );

  const top5 = db.collection("daily_top5");
  // One document per date — easy retrieval by date.
  await top5.createIndex({ date: 1 }, { unique: true });

  indexesEnsured = true;
}

async function getDb() {
  if (!clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
    });
    clientPromise = client.connect();
  }
  const client = await clientPromise;
  const db = client.db(DB_NAME);
  await ensureIndexes(db);
  return db;
}

module.exports = { getDb, DB_NAME };
