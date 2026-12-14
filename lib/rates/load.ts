import { cacheLife } from "next/cache";
import { KEYS, getRedis } from "../collector/store";
import { fetchCngnHistory, type DayPoint } from "./cngn";
import { FIRST_DAY, isDayIso, pickDay, watDayStart, type Day } from "./day";
import { watParts } from "./format";
import { pickRates, type Rates } from "./pick";
import { fetchSolana, type Solana } from "./solana";
import { readThrough } from "./stash";

const DAY = 86_400_000;
const HOUR = 3_600_000;

class Unavailable extends Error {}

// Cached functions throw instead of returning a failure, so a failure is never cached.
// The exported loaders catch it and hand the page null.
//
// 'use cache' lives in memory, which serverless hosts don't keep between requests, so the hourly
// upstreams (CoinGecko's cNGN history, Solana) are read through Redis: asked at most once an hour,
// with the last good answer kept for when they fail.

/**
 * Called when the store didn't answer. A failed cached call would otherwise leave the page with the
 * default 15-minute lifetime, so an outage page or a 503 card would outlive the outage. This keeps
 * it briefly instead; stale ≥ 30 s and expire ≥ 5 min keep it part of the prerendered page.
 */
async function briefly(): Promise<void> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 1, expire: 300 });
}

async function ratesCached(): Promise<Rates | null> {
  "use cache";
  // stale must be at least 5 minutes for the result to join the shared navigation shell (see cacheLife docs).
  cacheLife({ stale: 300, revalidate: 60, expire: 600 });
  const redis = getRedis();
  if (!redis) return null;
  const members = await redis.zrange<unknown[]>(KEYS.snapshots, Date.now() - 7 * DAY, "+inf", {
    byScore: true,
  });
  return pickRates(members);
}

async function cngnCached(): Promise<DayPoint[]> {
  "use cache";
  cacheLife("minutes");
  const days = await readThrough(getRedis(), KEYS.cngnHistory, { maxAgeMs: HOUR, fetch: () => fetchCngnHistory() });
  if (!days) throw new Unavailable("cNGN history unavailable");
  return days;
}

async function solanaCached(): Promise<Solana> {
  "use cache";
  cacheLife("minutes");
  const s = await readThrough(getRedis(), KEYS.solana, {
    maxAgeMs: HOUR,
    fetch: () => fetchSolana(),
    complete: (v) => v.usdc !== null && v.usdt !== null && v.pool !== null,
  });
  if (!s || (s.usdc === null && s.usdt === null && s.pool === null)) throw new Unavailable("Solana figures unavailable");
  return s;
}

async function dayCached(iso: string): Promise<Day | null> {
  "use cache";
  const now = Date.now();
  const today = watParts(now).isoDate;
  if (iso > today) {
    // Tomorrow's page should appear soon after midnight, so a future day is only remembered briefly.
    cacheLife("minutes");
    return null;
  }
  const redis = getRedis();
  if (!redis) throw new Unavailable("Redis not configured");
  const start = watDayStart(iso);
  // 7 days before the day for the chart and the comparison, and the next day to know whether it has a page.
  const members = await redis.zrange<unknown[]>(KEYS.snapshots, start - 7 * DAY, start + 2 * DAY - 1, {
    byScore: true,
  });
  const day = pickDay(members, iso, now);
  if (!day) cacheLife("minutes");
  else if (day.isToday) cacheLife({ stale: 300, revalidate: 60, expire: 600 });
  else cacheLife("days");
  return day;
}

export type DayResult = { kind: "day"; day: Day } | { kind: "missing" } | { kind: "unavailable" };

/**
 * One WAT day's rates. "missing" for a malformed date, a day before collection began (neither asks
 * Redis, so walking through dates can't spend the collector's quota) or a day with nothing collected.
 */
export async function loadDay(iso: string): Promise<DayResult> {
  if (!isDayIso(iso) || iso < FIRST_DAY) return { kind: "missing" };
  try {
    const day = await dayCached(iso);
    return day ? { kind: "day", day } : { kind: "missing" };
  } catch {
    await briefly();
    return { kind: "unavailable" };
  }
}

/** The last 7 days of collected rates, or null when nothing is collected or Redis is unreachable. */
export async function loadRates(): Promise<Rates | null> {
  try {
    return await ratesCached();
  } catch {
    await briefly();
    return null;
  }
}

/** 90 days of cNGN daily premiums, or null when CoinGecko didn't answer. */
export async function loadCngn(): Promise<DayPoint[] | null> {
  try {
    return await cngnCached();
  } catch {
    return null;
  }
}

/** Stablecoin supply on Solana and the Orca cNGN pool, or null when every source failed. */
export async function loadSolana(): Promise<Solana | null> {
  try {
    return await solanaCached();
  } catch {
    return null;
  }
}
