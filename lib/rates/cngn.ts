import { coingeckoRequest } from "../collector/coingecko";

type Env = Record<string, string | undefined>;

/** One day's on-chain naira premium. `day` is a UTC date; `premium` a percent to 2 dp. */
export type DayPoint = { day: string; premium: number };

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

/** 90 days of cNGN in naira from CoinGecko, as daily premiums. Null on any failure. */
export async function fetchCngnHistory(
  opts: { fetchImpl?: typeof fetch; env?: Env; timeoutMs?: number } = {},
): Promise<DayPoint[] | null> {
  const { url, headers } = coingeckoRequest(HISTORY_PATH, opts.env ?? process.env);
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      headers: { accept: "application/json", ...headers },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { prices?: unknown };
    if (!Array.isArray(body.prices)) return null;
    const days = dailyPremiums(body.prices as [number, number][]);
    return days.length > 0 ? days : null;
  } catch {
    return null;
  }
}
