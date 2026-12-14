import { Redis } from "@upstash/redis";
import type { Snapshot, Source } from "./types";

type Env = Record<string, string | undefined>;

export const KEYS = {
  snapshots: "aboki:snapshots",
  last: (s: Source) => `aboki:last:${s}`,
  /** Last good upstream answers the page reads through (see lib/rates/stash.ts). */
  cngnHistory: "aboki:stash:cngn-history",
  solana: "aboki:stash:solana",
} as const;

/** The slice of the Upstash client the collector uses. */
export type RedisLike = {
  zadd(key: string, m: { score: number; member: string }): Promise<unknown>;
  set(key: string, v: string): Promise<unknown>;
  zcard(key: string): Promise<number>;
  get(key: string): Promise<unknown>;
};

/** Upstash client from env, or null when it isn't configured. */
export function getRedis(env: Env = process.env): Redis | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return new Redis({ url, token });
}

/** Adds the snapshot to the sorted set (score = ts) and stamps the source's last write. */
export async function saveSnapshot(redis: RedisLike, s: Snapshot): Promise<void> {
  await redis.zadd(KEYS.snapshots, { score: s.ts, member: JSON.stringify(s) });
  await redis.set(KEYS.last(s.source), String(s.ts));
}

const toTs = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

export async function getStatus(
  redis: RedisLike,
): Promise<{ count: number; lastBySource: Record<Source, number | null> }> {
  const [count, laptop, vercel] = await Promise.all([
    redis.zcard(KEYS.snapshots),
    redis.get(KEYS.last("laptop")),
    redis.get(KEYS.last("vercel")),
  ]);
  return { count, lastBySource: { laptop: toTs(laptop), vercel: toTs(vercel) } };
}
