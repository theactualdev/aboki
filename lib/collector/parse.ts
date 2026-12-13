import type { Cngn, LunoTicker, Official, Venue } from "./types";

type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);

/** A finite number, or a string that parses to one; otherwise null. */
function num(x: unknown): number | null {
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  if (typeof x === "string" && x.trim() !== "") {
    const n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const str = (x: unknown): string | null => (typeof x === "string" ? x : null);

function list(json: unknown, key: string): unknown[] {
  if (!isObj(json)) return [];
  const v = json[key];
  return Array.isArray(v) ? v : [];
}

/** NGN-quoted USDT/USDC tickers from CoinGecko `/exchanges/{id}/tickers` or `/coins/{id}/tickers`. */
export function parseCoinGeckoTickers(json: unknown): Venue[] {
  const out: Venue[] = [];
  for (const t of list(json, "tickers")) {
    if (!isObj(t)) continue;
    const base = t.base;
    if (t.target !== "NGN" || (base !== "USDT" && base !== "USDC")) continue;
    const last = num(t.last);
    const volumeBase = num(t.volume);
    if (last === null || volumeBase === null) continue;
    const market = isObj(t.market) ? t.market : {};
    const convertedLast = isObj(t.converted_last) ? t.converted_last : {};
    const convertedVolume = isObj(t.converted_volume) ? t.converted_volume : {};
    out.push({
      exchange: str(market.identifier) ?? "unknown",
      base,
      target: "NGN",
      last,
      volumeBase,
      volumeUsd: num(convertedVolume.usd),
      convertedLastUsd: num(convertedLast.usd),
      spreadPct: num(t.bid_ask_spread_percentage),
      lastTradedAt: str(t.last_traded_at),
      isStale: t.is_stale === true,
      isAnomaly: t.is_anomaly === true,
    });
  }
  return out;
}

/** Official baseline (USDT/USDC in NGN and USD) and cNGN from CoinGecko `/simple/price`. */
export function parseSimplePrice(json: unknown): { official: Official | null; cngn: Cngn | null } {
  const root = isObj(json) ? json : {};
  const usdt = isObj(root.tether) ? root.tether : null;
  const usdc = isObj(root["usd-coin"]) ? root["usd-coin"] : null;
  const c = isObj(root["compliant-naira"]) ? root["compliant-naira"] : null;

  let official: Official | null = null;
  if (usdt && usdc) {
    const usdtNgn = num(usdt.ngn);
    const usdcNgn = num(usdc.ngn);
    const usdtUsd = num(usdt.usd);
    const usdcUsd = num(usdc.usd);
    const updatedAt = num(usdt.last_updated_at) ?? num(usdc.last_updated_at);
    if (usdtNgn !== null && usdcNgn !== null && usdtUsd !== null && usdcUsd !== null && updatedAt !== null) {
      official = { usdtNgn, usdcNgn, usdtUsd, usdcUsd, updatedAt };
    }
  }

  let cngn: Cngn | null = null;
  if (c) {
    const ngn = num(c.ngn);
    const usd = num(c.usd);
    const updatedAt = num(c.last_updated_at);
    if (ngn !== null && usd !== null && updatedAt !== null) {
      cngn = { ngn, usd, volume24hUsd: num(c.usd_24h_vol), updatedAt };
    }
  }

  return { official, cngn };
}

/** Luno's public `/api/1/tickers`. Luno sends prices as strings. */
export function parseLunoTickers(json: unknown): LunoTicker[] {
  const out: LunoTicker[] = [];
  for (const t of list(json, "tickers")) {
    if (!isObj(t)) continue;
    const pair = str(t.pair);
    const bid = num(t.bid);
    const ask = num(t.ask);
    const lastTrade = num(t.last_trade);
    const volume24h = num(t.rolling_24_hour_volume);
    const ts = num(t.timestamp);
    if (pair === null || bid === null || ask === null || lastTrade === null || volume24h === null || ts === null) {
      continue;
    }
    out.push({ pair, bid, ask, lastTrade, volume24h, ts, status: str(t.status) ?? "UNKNOWN" });
  }
  return out;
}
