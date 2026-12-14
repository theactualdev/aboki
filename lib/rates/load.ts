import { cacheLife } from "next/cache";
import { KEYS, getRedis } from "../collector/store";
import { fetchCngnHistory, type DayPoint } from "./cngn";
import { pickRates, type Rates } from "./pick";
import { fetchSolana, type Solana } from "./solana";

const DAY = 86_400_000;

class Unavailable extends Error {}

// Cached functions throw instead of returning a failure, so a bad minute isn't cached for an hour.
// The exported loaders catch it and hand the page null.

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
  cacheLife("hours");
  const days = await fetchCngnHistory();
  if (!days) throw new Unavailable("cNGN history unavailable");
  return days;
}

async function solanaCached(): Promise<Solana> {
  "use cache";
  cacheLife("hours");
  const s = await fetchSolana();
  if (s.usdc === null && s.usdt === null && s.pool === null) throw new Unavailable("Solana figures unavailable");
  return s;
}

/** The last 7 days of collected rates, or null when nothing is collected or Redis is unreachable. */
export async function loadRates(): Promise<Rates | null> {
  try {
    return await ratesCached();
  } catch {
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
