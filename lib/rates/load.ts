import { cacheLife } from "next/cache";
import { KEYS, getRedis } from "../collector/store";
import { fetchCngnHistory, type OnChainHistory } from "./cngn";
import { FIRST_DAY, isDayIso, latestDay, pickDay, settled, watDayStart, type Day } from "./day";
import { watParts } from "./format";
import { pickRates } from "./pick";
import { readPoints } from "./points";
import { fetchSolana, type Solana } from "./solana";
import { readThrough } from "./stash";

const DAY = 86_400_000;
const HOUR = 3_600_000;

// Each cached function answers with its result and picks how long to keep it, failures included:
// a failure is kept only briefly. (They used to throw so a failure was never cached, but Next logs
// those throws as errors.) A store that throws on its own is still caught by the loaders.
//
// 'use cache' lives in memory, which serverless hosts don't keep between requests, so the hourly
// upstreams (CoinGecko's cNGN history, Solana) are read through Redis: asked at most once an hour,
// with the last good answer kept for when they fail.

/** Today's page refreshes every minute. stale must be at least 5 minutes to join the shared navigation shell. */
const LIVE = { stale: 300, revalidate: 60, expire: 600 } as const;
/**
 * For when the store or an upstream didn't answer. Without it an outage page or a 503 card would keep
 * the default 15-minute lifetime and outlive the outage; stale ≥ 30 s and expire ≥ 5 min keep it part
 * of the prerendered page.
 */
const BRIEF = { stale: 30, revalidate: 1, expire: 300 } as const;

async function briefly(): Promise<void> {
  "use cache";
  cacheLife(BRIEF);
}

async function homeCached(): Promise<Day | null> {
  "use cache";
  const redis = getRedis();
  if (!redis) {
    cacheLife(BRIEF);
    return null;
  }
  const now = Date.now();
  const rates = pickRates(await readPoints(redis, now - 7 * DAY, "+inf"));
  if (!rates) {
    cacheLife("minutes");
    return null;
  }
  cacheLife(LIVE);
  return latestDay(rates, now);
}

async function cngnCached(): Promise<OnChainHistory | null> {
  "use cache";
  const history = await readThrough(getRedis(), KEYS.cngnHistory, { maxAgeMs: HOUR, fetch: () => fetchCngnHistory() });
  if (history) cacheLife("minutes");
  else cacheLife(BRIEF);
  return history;
}

async function solanaCached(): Promise<Solana | null> {
  "use cache";
  const s = await readThrough(getRedis(), KEYS.solana, {
    maxAgeMs: HOUR,
    fetch: () => fetchSolana(),
    complete: (v) => v.usdc !== null && v.usdt !== null && v.pool !== null,
  });
  const some = s !== null && (s.usdc !== null || s.usdt !== null || s.pool !== null);
  if (!some) {
    cacheLife(BRIEF);
    return null;
  }
  cacheLife("minutes");
  return s;
}

export type DayResult = { kind: "day"; day: Day } | { kind: "missing" } | { kind: "unavailable" };

const MISSING: DayResult = { kind: "missing" };

async function dayCached(iso: string): Promise<DayResult> {
  "use cache";
  const now = Date.now();
  if (iso > watParts(now).isoDate) {
    // Tomorrow's page should appear soon after midnight, so a future day is only remembered briefly.
    cacheLife("minutes");
    return MISSING;
  }
  const redis = getRedis();
  if (!redis) {
    cacheLife(BRIEF);
    return { kind: "unavailable" };
  }
  const start = watDayStart(iso);
  // 7 days before the day for the chart and the comparison, and the next day to know whether it has a page.
  const day = pickDay(await readPoints(redis, start - 7 * DAY, start + 2 * DAY - 1), iso, now);
  // A past day is kept for days only once it's settled: just after midnight its next day may have no
  // rates yet, and its last write may still be landing.
  if (!day) {
    cacheLife("minutes");
    return MISSING;
  }
  if (day.isToday) cacheLife(LIVE);
  else if (settled(day, now)) cacheLife("days");
  else cacheLife("minutes");
  return { kind: "day", day };
}

/**
 * One WAT day's rates. "missing" for a malformed date, a day before collection began (neither asks
 * Redis, so walking through dates can't spend the collector's quota) or a day with nothing collected.
 */
export async function loadDay(iso: string): Promise<DayResult> {
  if (!isDayIso(iso) || iso < FIRST_DAY) return MISSING;
  try {
    return await dayCached(iso);
  } catch {
    await briefly();
    return { kind: "unavailable" };
  }
}

/** The home page's day: the latest rate and the 7 days before it. Null when nothing is collected or Redis didn't answer. */
export async function loadHome(): Promise<Day | null> {
  try {
    return await homeCached();
  } catch {
    await briefly();
    return null;
  }
}

/** 90 days of cNGN premiums, daily and hourly, or null when CoinGecko didn't answer. */
export async function loadCngn(): Promise<OnChainHistory | null> {
  try {
    return await cngnCached();
  } catch {
    await briefly();
    return null;
  }
}

/** Stablecoin supply on Solana and the Orca cNGN pool, or null when every source failed. */
export async function loadSolana(): Promise<Solana | null> {
  try {
    return await solanaCached();
  } catch {
    await briefly();
    return null;
  }
}
