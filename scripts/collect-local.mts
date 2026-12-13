/**
 * Laptop collector: same code as /api/collect, run every 5 minutes from this machine.
 * Appends every snapshot to data/snapshots.laptop.jsonl and, when Upstash is configured
 * in .env.local, also writes it to Redis. Stop it (Ctrl+C) once the deployed route has
 * written, then import the JSONL with `npm run collect:import -- data/snapshots.laptop.jsonl`.
 */
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { BUCKET_MS, collectSnapshot } from "../lib/collector/collect";
import { getRedis, saveSnapshot } from "../lib/collector/store";
import type { Snapshot } from "../lib/collector/types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const FILE = "data/snapshots.laptop.jsonl";
const OFFSET_MS = 15_000;
mkdirSync("data", { recursive: true });
const redis = getRedis();

function summary(s: Snapshot): string {
  const street = s.venues.find((v) => v.base === "USDT")?.last ?? s.luno.find((t) => t.pair === "USDTNGN")?.lastTrade;
  const official = s.official?.usdtNgn;
  const premium = street && official ? `${((street / official - 1) * 100).toFixed(2)}%` : "n/a";
  const vol = s.luno.find((t) => t.pair === "USDTNGN")?.volume24h;
  return [
    new Date(s.ts).toISOString(),
    `street ₦${street ?? "?"}`,
    `official ₦${official ?? "?"}`,
    `premium ${premium}`,
    `luno 24h vol ${vol ?? "?"} USDT`,
    `errors ${s.errors.length}${s.errors.length ? ` (${s.errors.join("; ")})` : ""}`,
  ].join(" · ");
}

async function tick(): Promise<void> {
  try {
    const s = await collectSnapshot("laptop");
    appendFileSync(FILE, JSON.stringify(s) + "\n");
    let stored = "no";
    if (redis) {
      try {
        await saveSnapshot(redis, s);
        stored = "yes";
      } catch (e) {
        stored = `FAILED (${e instanceof Error ? e.message : String(e)})`;
      }
    }
    console.log(`${summary(s)} · redis ${stored}`);
  } catch (e) {
    console.error(new Date().toISOString(), "tick failed:", e);
  }
}

function scheduleNext(): void {
  const now = Date.now();
  const next = Math.floor(now / BUCKET_MS) * BUCKET_MS + BUCKET_MS + OFFSET_MS;
  setTimeout(async () => {
    await tick();
    scheduleNext();
  }, next - now);
}

console.log(`laptop collector → ${FILE}${redis ? " + Upstash Redis" : " (Redis not configured)"}; every 5 min`);
await tick();
scheduleNext();
