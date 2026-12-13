import { describe, expect, it } from "vitest";
import cgTickers from "./fixtures/cg-luno-tickers.json";
import cgPrice from "./fixtures/cg-simple-price.json";
import lunoTickers from "./fixtures/luno-tickers.json";
import {
  parseCoinGeckoTickers,
  parseLunoTickers,
  parseSimplePrice,
} from "../lib/collector/parse";

describe("parseCoinGeckoTickers", () => {
  it("keeps only USDT/USDC tickers quoted in NGN", () => {
    const rows = parseCoinGeckoTickers(cgTickers);
    expect(rows.map((r) => r.base).sort()).toEqual(["USDC", "USDT"]);
    expect(rows.every((r) => r.target === "NGN" && r.exchange === "luno")).toBe(true);
  });

  it("maps the Luno USDT/NGN ticker's price, volume and freshness", () => {
    const usdt = parseCoinGeckoTickers(cgTickers).find((r) => r.base === "USDT")!;
    expect(usdt.last).toBe(1492.59);
    expect(usdt.volumeBase).toBe(86710.357);
    expect(usdt.volumeUsd).toBe(94296);
    expect(usdt.convertedLastUsd).toBe(1.087);
    expect(usdt.spreadPct).toBe(0.02947);
    expect(usdt.lastTradedAt).toBe("2026-12-13T22:13:10+00:00");
    expect(usdt.isStale).toBe(false);
    expect(usdt.isAnomaly).toBe(false);
  });

  it("keeps stale tickers but flags them", () => {
    const usdc = parseCoinGeckoTickers(cgTickers).find((r) => r.base === "USDC")!;
    expect(usdc.isStale).toBe(true);
    expect(usdc.last).toBe(1500);
  });

  it("drops non-stablecoin and non-NGN rows", () => {
    expect(
      parseCoinGeckoTickers({
        tickers: [
          { base: "BTC", target: "NGN", last: 1, volume: 1, market: { identifier: "luno" } },
          { base: "USDT", target: "ZAR", last: 18, volume: 1, market: { identifier: "luno" } },
        ],
      }),
    ).toEqual([]);
  });

  it("returns [] for junk input", () => {
    expect(parseCoinGeckoTickers(null)).toEqual([]);
    expect(parseCoinGeckoTickers({ tickers: "nope" })).toEqual([]);
  });
});

describe("parseSimplePrice", () => {
  it("reads the official baseline for USDT and USDC", () => {
    const { official } = parseSimplePrice(cgPrice);
    expect(official).toEqual({
      usdtNgn: 1372.62,
      usdcNgn: 1372.76,
      usdtUsd: 0.999545,
      usdcUsd: 0.999643,
      updatedAt: 1797200219,
    });
  });

  it("reads cNGN price and 24h USD volume", () => {
    const { cngn } = parseSimplePrice(cgPrice);
    expect(cngn?.ngn).toBe(0.937496);
    expect(cngn?.usd).toBe(0.00068268);
    expect(cngn?.volume24hUsd).toBeCloseTo(5026.78, 2);
    expect(cngn?.updatedAt).toBe(1797200219);
  });

  it("returns nulls when the coins are missing", () => {
    expect(parseSimplePrice({})).toEqual({ official: null, cngn: null });
    expect(parseSimplePrice(undefined)).toEqual({ official: null, cngn: null });
  });
});

describe("parseLunoTickers", () => {
  it("turns Luno's number strings into numbers", () => {
    const usdt = parseLunoTickers(lunoTickers).find((r) => r.pair === "USDTNGN")!;
    expect(usdt).toEqual({
      pair: "USDTNGN",
      bid: 1492.59,
      ask: 1493.03,
      lastTrade: 1492.59,
      volume24h: 86822.501,
      ts: 1797200169313,
      status: "ACTIVE",
    });
  });

  it("drops rows whose numbers don't parse", () => {
    const rows = parseLunoTickers({
      tickers: [
        { pair: "USDTNGN", timestamp: 1, bid: "abc", ask: "1", last_trade: "1", rolling_24_hour_volume: "1", status: "ACTIVE" },
      ],
    });
    expect(rows).toEqual([]);
  });
});
