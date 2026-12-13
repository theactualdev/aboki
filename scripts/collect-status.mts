/** Prints how many snapshots Redis holds and when each source last wrote. */
import { existsSync } from "node:fs";
import { getRedis, getStatus } from "../lib/collector/store";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const redis = getRedis();
if (!redis) {
  console.error("UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set (.env.local).");
  process.exit(1);
}

const { count, lastBySource } = await getStatus(redis);
const ago = (ts: number | null) =>
  ts === null ? "never" : `${new Date(ts).toISOString()} (${Math.round((Date.now() - ts) / 60_000)} min ago)`;
console.log(`snapshots: ${count}`);
console.log(`last vercel write: ${ago(lastBySource.vercel)}`);
console.log(`last laptop write: ${ago(lastBySource.laptop)}`);
