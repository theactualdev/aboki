import { Redis } from "@upstash/redis";
import { toRatePoint } from "../rates/snapshots";
import type { Snapshot, Source } from "./types";

type Env = Record<string, string | undefined>;

export const KEYS = {
  snapshots: "aboki:snapshots",
  /** The same readings cut to what the page draws (see pointMember), about a tenth of the size. */
  points: "aboki:points",
  /** When the deployed collector wrote its first compact point: readers need full snapshots only before it. */
  pointsSince: "aboki:points:since",
  last: (s: Source) => `aboki:last:${s}`,
  /** Last good upstream answers the page reads through (see lib/rates/stash.ts). */
  /** v2 holds daily and hourly points; the first key's daily-only value would be read as the wrong shape. */
  cngnHistory: "aboki:stash:cngn-history-v2",
  solana: "aboki:stash:solana",
} as const;

/** The slice of the Upstash client the collector uses. */
export type RedisLike = {
  zadd(key: string, m: { score: number; member: string }): Promise<unknown>;
  set(key: string, v: string, opts?: { nx: true }): Promise<unknown>;
  zcard(key: string): Promise<number>;
  get(key: string): Promise<unknown>;
};

/**
 * Upstash client from env, or null when it isn't configured. A request that hasn't finished after
 * `timeoutMs` is abandoned, so a store that doesn't answer fails a page in seconds instead of hanging
 * it for minutes. 10 s leaves room for a busy build: a read that takes ~1 s timed out at 4 s there.
 * A dropped connection is retried with the client's default backoff (5 more tries over ~4 s); the time
 * limit covers all of them, and a request that hits it isn't retried.
 */
export function getRedis(env: Env = process.env, { timeoutMs = 10_000 }: { timeoutMs?: number } = {}): Redis | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return new Redis({ url, token, signal: () => AbortSignal.timeout(timeoutMs) });
}

/** A snapshot's compact point: its time, bucket, source and the two rates. Null when it has no street rate. */
export function pointMember(s: Snapshot): string | null {
  const p = toRatePoint(s);
  if (!p) return null;
  return JSON.stringify({ p: 1, ts: s.ts, bucket: s.bucket, source: s.source, street: p.street, official: p.official });
}

/**
 * Adds the snapshot and its compact point to their sorted sets (score = ts) and stamps the source's last
 * write. `live` is the deployed collector: its first compact point sets the mark readers switch at. A laptop
 * run or an import of old readings never moves the mark, so it can't hide readings that only have snapshots.
 * The point goes first: if that write fails nothing else is stored, so there's never a snapshot after the
 * mark that pages can't see (they read only points there). The route then fails and QStash tries again.
 */
export async function saveSnapshot(redis: RedisLike, s: Snapshot, { live = false }: { live?: boolean } = {}): Promise<void> {
  const point = pointMember(s);
  if (point) {
    await redis.zadd(KEYS.points, { score: s.ts, member: point });
    if (live) await redis.set(KEYS.pointsSince, String(s.ts), { nx: true });
  }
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
