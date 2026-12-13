/** One NGN-quoted stablecoin market, as CoinGecko reports it. */
export type Venue = {
  exchange: string;
  base: "USDT" | "USDC";
  target: "NGN";
  /** Naira per coin. */
  last: number;
  /** 24h volume in coins. */
  volumeBase: number;
  /** 24h volume in USD, as CoinGecko converts it. */
  volumeUsd: number | null;
  /** CoinGecko's own USD value of `last`: 1.087 means a +8.7% street premium. */
  convertedLastUsd: number | null;
  spreadPct: number | null;
  lastTradedAt: string | null;
  isStale: boolean;
  isAnomaly: boolean;
};

/** Luno's own public ticker: order-book top and rolling 24h volume. */
export type LunoTicker = {
  pair: string;
  bid: number;
  ask: number;
  lastTrade: number;
  volume24h: number;
  /** Luno's timestamp, ms. */
  ts: number;
  status: string;
};

/** CoinGecko's USD price converted with its forex feed: the official-rate baseline. */
export type Official = {
  usdtNgn: number;
  usdcNgn: number;
  usdtUsd: number;
  usdcUsd: number;
  /** CoinGecko's last_updated_at, seconds. */
  updatedAt: number;
};

export type Cngn = {
  ngn: number;
  usd: number;
  volume24hUsd: number | null;
  /** CoinGecko's last_updated_at, seconds. */
  updatedAt: number;
};

export type Source = "vercel" | "laptop";

export type Snapshot = {
  v: 1;
  /** Collector clock, ms. */
  ts: number;
  /** ts floored to the 5-minute bucket, ms. */
  bucket: number;
  source: Source;
  venues: Venue[];
  luno: LunoTicker[];
  official: Official | null;
  cngn: Cngn | null;
  errors: string[];
};
