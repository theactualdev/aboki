import { describe, expect, it } from "vitest";
import { bigAmount } from "../lib/rates/format";
import { parsePool, parseSupply, poolRequest, stablecoinLine } from "../lib/rates/solana";

describe("parseSupply", () => {
  it("reads uiAmount from getTokenSupply", () => {
    const json = {
      jsonrpc: "2.0",
      id: 1,
      result: { context: { slot: 1 }, value: { amount: "8460000000000000", decimals: 6, uiAmount: 8460000000, uiAmountString: "8460000000" } },
    };
    expect(parseSupply(json)).toBe(8_460_000_000);
  });

  it("returns null for an RPC error or a missing value", () => {
    expect(parseSupply({ jsonrpc: "2.0", id: 1, error: { code: -32005, message: "busy" } })).toBeNull();
    expect(parseSupply(null)).toBeNull();
  });
});

describe("parsePool", () => {
  it("reads depth, 24h volume and the cNGN price from GeckoTerminal's pool shape", () => {
    const json = {
      data: {
        attributes: {
          reserve_in_usd: "47612.33",
          volume_usd: { h24: "508.12" },
          base_token_price_usd: "0.000686341",
        },
      },
    };
    expect(parsePool(json)).toEqual({ reserveUsd: 47612.33, vol24hUsd: 508.12, cngnUsd: 0.000686341 });
  });

  it("returns null when the price is missing or zero", () => {
    expect(parsePool({ data: { attributes: { reserve_in_usd: "1", volume_usd: { h24: "1" }, base_token_price_usd: "0" } } })).toBeNull();
    expect(parsePool({})).toBeNull();
  });
});

describe("poolRequest", () => {
  const POOL = "/networks/solana/pools/DdYMJgiucDr2VuTrYceYDDgGsUAtihvAkUdPjFjYm6ZS";

  it("uses GeckoTerminal's public API without a CoinGecko key", () => {
    expect(poolRequest({}).url).toBe(`https://api.geckoterminal.com/api/v2${POOL}`);
  });

  it("uses CoinGecko's on-chain endpoint with a key", () => {
    const r = poolRequest({ COINGECKO_API_KEY: "k", COINGECKO_API_PLAN: "demo" });
    expect(r.url).toBe(`https://api.coingecko.com/api/v3/onchain${POOL}`);
    expect(r.headers["x-cg-demo-api-key"]).toBe("k");
  });
});

describe("bigAmount", () => {
  it("words large amounts the way people say them", () => {
    expect(bigAmount(18.39e12)).toBe("18.4 trillion");
    expect(bigAmount(8.4612e9)).toBe("8.46 billion");
    expect(bigAmount(3.2e6)).toBe("3.2 million");
    expect(bigAmount(47_612)).toBe("47.6k");
    expect(bigAmount(508.4)).toBe("508");
  });
});

describe("stablecoinLine", () => {
  it("gives the naira total only when both supplies loaded", () => {
    expect(stablecoinLine(8.26e9, 3.84e9, 1494.51)).toEqual({
      total: "₦18.1 trillion",
      text: " in dollar stablecoins: $8.26 billion of USDC and $3.84 billion of USDT.",
    });
  });

  it("says which supply is missing instead of an understated total", () => {
    expect(stablecoinLine(8.26e9, null, 1494.51)).toEqual({
      total: null,
      text: "$8.26 billion of USDC is on Solana; the USDT figure didn’t load.",
    });
    expect(stablecoinLine(null, 3.84e9, 1494.51)).toEqual({
      total: null,
      text: "$3.84 billion of USDT is on Solana; the USDC figure didn’t load.",
    });
  });

  it("says so when neither supply loaded", () => {
    expect(stablecoinLine(null, null, 1494.51)).toEqual({
      total: null,
      text: "Stablecoin supply on Solana didn’t load.",
    });
  });
});
