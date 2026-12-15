import { coingeckoRequest } from "../collector/coingecko";

type Env = Record<string, string | undefined>;

/** One day's on-chain naira premium. `day` is a UTC date; `premium` a percent to 2 dp. */
export type DayPoint = { day: string; premium: number };

/** One of CoinGecko's on-chain premiums: hourly over its 90 days. `t` is ms; `premium` a percent to 2 dp. */
export type HourPoint = { t: number; premium: number };

/** The same 90 days twice: one point a day for the 90-day view, every point for the shorter views. */
export type OnChainHistory = { daily: DayPoint[]; hourly: HourPoint[] };

const HISTORY_PATH = "/coins/compliant-naira/market_chart?vs_currency=ngn&days=90";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * cNGN is meant to be worth ₦1. Priced in naira through the dollar, it comes out below ₦1 when
 * the dollar costs more on-chain than at the forex rate: premium = 1/price − 1.
 * One value per UTC day: the median (upper middle for an even count).
 */
export function dailyPremiums(prices: [number, number][]): DayPoint[] {
  const byDay = new Map<string, number[]>();
  for (const [ts, price] of prices) {
    if (!(price > 0) || !Number.isFinite(ts)) continue;
    const day = new Date(ts).toISOString().slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push((1 / price - 1) * 100);
    byDay.set(day, list);
  }
  return [...byDay]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, xs]) => {
      const sorted = [...xs].sort((a, b) => a - b);
      return { day, premium: round2(sorted[Math.floor(sorted.length / 2)]) };
    });
}

/** Every point as a premium, in time order. CoinGecko gives cNGN hourly over 90 days. */
export function hourlyPremiums(prices: [number, number][]): HourPoint[] {
  return prices
    .filter(([ts, price]) => price > 0 && Number.isFinite(ts))
    .map(([t, price]) => ({ t, premium: round2((1 / price - 1) * 100) }))
    .sort((a, b) => a.t - b.t);
}

/** 90 days of cNGN in naira from CoinGecko, as daily and hourly premiums. Null on any failure. */
export async function fetchCngnHistory(
  opts: { fetchImpl?: typeof fetch; env?: Env; timeoutMs?: number } = {},
): Promise<OnChainHistory | null> {
  const { url, headers } = coingeckoRequest(HISTORY_PATH, opts.env ?? process.env);
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      headers: { accept: "application/json", ...headers },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { prices?: unknown };
    if (!Array.isArray(body.prices)) return null;
    const prices = body.prices as [number, number][];
    const daily = dailyPremiums(prices);
    return daily.length > 0 ? { daily, hourly: hourlyPremiums(prices) } : null;
  } catch {
    return null;
  }
}
