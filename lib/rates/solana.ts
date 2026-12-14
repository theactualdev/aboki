import { coingeckoRequest } from "../collector/coingecko";
import { bigAmount } from "./format";

type Env = Record<string, string | undefined>;

export const SOLANA_RPC = "https://api.mainnet-beta.solana.com";
export const MINTS = {
  usdc: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  usdt: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
} as const;
/** Orca's cNGN/USDC pool. */
const POOL_PATH = "/networks/solana/pools/DdYMJgiucDr2VuTrYceYDDgGsUAtihvAkUdPjFjYm6ZS";

export type Pool = { reserveUsd: number; vol24hUsd: number; cngnUsd: number };
export type Solana = { usdc: number | null; usdt: number | null; pool: Pool | null };

/** `getTokenSupply` → whole tokens, or null. */
export function parseSupply(json: unknown): number | null {
  const v = (json as { result?: { value?: { uiAmount?: unknown } } } | null)?.result?.value?.uiAmount;
  return typeof v === "number" && v > 0 ? v : null;
}

const num = (v: unknown) => (typeof v === "string" || typeof v === "number" ? Number(v) : NaN);

/** CoinGecko on-chain / GeckoTerminal pool → depth, 24h volume and cNGN's dollar price, or null. */
export function parsePool(json: unknown): Pool | null {
  const a = (json as { data?: { attributes?: Record<string, unknown> } } | null)?.data?.attributes;
  if (!a) return null;
  const reserveUsd = num(a.reserve_in_usd);
  const vol24hUsd = num((a.volume_usd as { h24?: unknown } | undefined)?.h24);
  const cngnUsd = num(a.base_token_price_usd);
  if (![reserveUsd, vol24hUsd, cngnUsd].every(Number.isFinite) || cngnUsd <= 0) return null;
  return { reserveUsd, vol24hUsd, cngnUsd };
}

/** CoinGecko's on-chain endpoint when a key is set; GeckoTerminal (CoinGecko's public on-chain API) otherwise. */
export function poolRequest(env: Env = process.env): { url: string; headers: Record<string, string> } {
  if (!env.COINGECKO_API_KEY?.trim()) return { url: `https://api.geckoterminal.com/api/v2${POOL_PATH}`, headers: {} };
  return coingeckoRequest(`/onchain${POOL_PATH}`, env);
}

/**
 * The supply sentence. The naira total (shown bold) appears only when both supplies loaded,
 * so a missing figure never shows as a smaller total.
 */
export function stablecoinLine(
  usdc: number | null,
  usdt: number | null,
  street: number,
): { total: string | null; text: string } {
  if (usdc !== null && usdt !== null) {
    return {
      total: `₦${bigAmount((usdc + usdt) * street)}`,
      text: ` in dollar stablecoins: $${bigAmount(usdc)} of USDC and $${bigAmount(usdt)} of USDT.`,
    };
  }
  if (usdc !== null) return { total: null, text: `$${bigAmount(usdc)} of USDC is on Solana; the USDT figure didn’t load.` };
  if (usdt !== null) return { total: null, text: `$${bigAmount(usdt)} of USDT is on Solana; the USDC figure didn’t load.` };
  return { total: null, text: "Stablecoin supply on Solana didn’t load." };
}

async function getJson(url: string, init: RequestInit): Promise<unknown> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const supply = (mint: string) =>
  getJson(SOLANA_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTokenSupply", params: [mint] }),
  }).then(parseSupply);

/** USDC and USDT supply on Solana and the Orca cNGN pool. Each part is null when its source failed. */
export async function fetchSolana(env: Env = process.env): Promise<Solana> {
  const pool = poolRequest(env);
  const [usdc, usdt, poolJson] = await Promise.all([
    supply(MINTS.usdc),
    supply(MINTS.usdt),
    getJson(pool.url, { headers: { accept: "application/json", ...pool.headers } }),
  ]);
  return { usdc, usdt, pool: parsePool(poolJson) };
}
