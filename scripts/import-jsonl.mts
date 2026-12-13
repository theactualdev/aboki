/** Loads a collector JSONL file into Redis. Safe to re-run: identical snapshots dedupe in the sorted set. */
import { existsSync, readFileSync } from "node:fs";
import { getRedis, saveSnapshot } from "../lib/collector/store";
import type { Snapshot } from "../lib/collector/types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const file = process.argv[2] ?? "data/snapshots.laptop.jsonl";
const redis = getRedis();
if (!redis) {
  console.error("UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set (.env.local).");
  process.exit(1);
}

const lines = readFileSync(file, "utf8").split("\n").filter((l) => l.trim() !== "");
let ok = 0;
let bad = 0;
for (const line of lines) {
  try {
    const s = JSON.parse(line) as Snapshot;
    if (s.v !== 1 || typeof s.ts !== "number") throw new Error("not a v1 snapshot");
    await saveSnapshot(redis, s);
    ok++;
  } catch (e) {
    bad++;
    console.error(`skipped a line: ${e instanceof Error ? e.message : String(e)}`);
  }
}
console.log(`imported ${ok} snapshots from ${file}${bad ? `, skipped ${bad}` : ""}`);
