import { coingeckoRequest } from "./coingecko";
import { parseCoinGeckoTickers, parseLunoTickers, parseSimplePrice } from "./parse";
import type { Snapshot, Source } from "./types";

type Env = Record<string, string | undefined>;

export const BUCKET_MS = 300_000;
const TIMEOUT_MS = 10_000;

const TICKERS_PATH = "/exchanges/luno/tickers?coin_ids=tether,usd-coin";
const PRICE_PATH =
  "/simple/price?ids=tether,usd-coin,compliant-naira&vs_currencies=ngn,usd&include_24hr_vol=true&include_last_updated_at=true";
const LUNO_URL = "https://api.luno.com/api/1/tickers?pair=USDTNGN&pair=USDCNGN";

export const bucketOf = (ts: number): number => Math.floor(ts / BUCKET_MS) * BUCKET_MS;

/** A street rate (CoinGecko's Luno USDT ticker or Luno's own USDTNGN) plus the official baseline. */
export function isComplete(s: Snapshot): boolean {
  const street = s.venues.some((v) => v.base === "USDT") || s.luno.some((t) => t.pair === "USDTNGN");
  return street && s.official !== null;
}

class HttpError extends Error {}

async function getJson(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: { accept: "application/json", ...headers },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new HttpError(`HTTP ${res.status}`);
  return res.json();
}

function describe(name: string, reason: unknown): string {
  if (reason instanceof HttpError) return `${name}: ${reason.message}`;
  if (reason instanceof Error) return `${name}: ${reason.name === "Error" ? reason.message : reason.name}`;
  return `${name}: ${String(reason)}`;
}

/** One snapshot from all upstreams, fetched in parallel. Never throws: failures land in `errors`. */
export async function collectSnapshot(
  source: Source,
  opts: { now?: number; fetchImpl?: typeof fetch; env?: Env; timeoutMs?: number } = {},
): Promise<Snapshot> {
  const ts = opts.now ?? Date.now();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const env = opts.env ?? process.env;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const tickersReq = coingeckoRequest(TICKERS_PATH, env);
  const priceReq = coingeckoRequest(PRICE_PATH, env);

  const [tickers, price, luno] = await Promise.allSettled([
    getJson(fetchImpl, tickersReq.url, tickersReq.headers, timeoutMs),
    getJson(fetchImpl, priceReq.url, priceReq.headers, timeoutMs),
    getJson(fetchImpl, LUNO_URL, {}, timeoutMs),
  ]);

  // A call that answered 200 but held nothing usable is an error too, so gaps never go silent.
  const errors: string[] = [];

  const venues = tickers.status === "fulfilled" ? parseCoinGeckoTickers(tickers.value) : [];
  if (tickers.status === "rejected") errors.push(describe("coingecko-tickers", tickers.reason));
  else if (!venues.some((v) => v.base === "USDT")) errors.push("coingecko-tickers: no USDT/NGN ticker");

  const { official, cngn } =
    price.status === "fulfilled" ? parseSimplePrice(price.value) : { official: null, cngn: null };
  if (price.status === "rejected") errors.push(describe("coingecko-price", price.reason));
  else {
    if (!official) errors.push("coingecko-price: no baseline");
    if (!cngn) errors.push("coingecko-price: no cNGN");
  }

  const lunoRows = luno.status === "fulfilled" ? parseLunoTickers(luno.value) : [];
  if (luno.status === "rejected") errors.push(describe("luno-tickers", luno.reason));
  else if (!lunoRows.some((t) => t.pair === "USDTNGN")) errors.push("luno-tickers: no USDTNGN row");

  return { v: 1, ts, bucket: bucketOf(ts), source, venues, luno: lunoRows, official, cngn, errors };
}
