import { describe, expect, it } from "vitest";
import cgTickers from "./fixtures/cg-luno-tickers.json";
import cgPrice from "./fixtures/cg-simple-price.json";
import lunoTickers from "./fixtures/luno-tickers.json";
import { BUCKET_MS, bucketOf, collectSnapshot, isComplete } from "../lib/collector/collect";

type Route = (url: string) => Promise<Response>;

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

function fakeFetch(overrides: Partial<Record<"tickers" | "price" | "luno", Route>> = {}) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/exchanges/luno/tickers")) return (overrides.tickers ?? (() => ok(cgTickers)))(url);
    if (url.includes("/simple/price")) return (overrides.price ?? (() => ok(cgPrice)))(url);
    if (url.includes("api.luno.com")) return (overrides.luno ?? (() => ok(lunoTickers)))(url);
    throw new Error(`unexpected url ${url}`);
  }) as typeof fetch;
  return { impl, calls };
}

const NOW = Date.UTC(2026, 11, 13, 22, 17, 42);

describe("bucketOf", () => {
  it("floors to the 5-minute boundary", () => {
    expect(BUCKET_MS).toBe(300_000);
    expect(bucketOf(NOW)).toBe(Date.UTC(2026, 11, 13, 22, 15, 0));
  });
});

describe("collectSnapshot", () => {
  it("builds a complete snapshot when every upstream answers", async () => {
    const { impl, calls } = fakeFetch();
    const s = await collectSnapshot("laptop", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.v).toBe(1);
    expect(s.ts).toBe(NOW);
    expect(s.bucket).toBe(bucketOf(NOW));
    expect(s.source).toBe("laptop");
    expect(s.venues).toHaveLength(2);
    expect(s.luno).toHaveLength(2);
    expect(s.official?.usdtNgn).toBe(1372.62);
    expect(s.cngn?.ngn).toBe(0.937496);
    expect(s.errors).toEqual([]);
    expect(isComplete(s)).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls.some((u) => u.includes("coin_ids=tether,usd-coin"))).toBe(true);
    expect(calls.some((u) => u.includes("ids=tether,usd-coin,compliant-naira"))).toBe(true);
    expect(calls.some((u) => u.includes("pair=USDTNGN&pair=USDCNGN"))).toBe(true);
  });

  it("records a CoinGecko 429 and keeps the other upstreams", async () => {
    const { impl } = fakeFetch({ tickers: () => Promise.resolve(new Response("{}", { status: 429 })) });
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.venues).toEqual([]);
    expect(s.errors).toContain("coingecko-tickers: HTTP 429");
    expect(s.luno).toHaveLength(2);
    expect(s.official).not.toBeNull();
    // Luno's own USDTNGN row still counts as a street rate.
    expect(isComplete(s)).toBe(true);
  });

  it("records an aborted upstream and is incomplete without the baseline", async () => {
    const abort = () => Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
    const { impl } = fakeFetch({ price: abort });
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.official).toBeNull();
    expect(s.cngn).toBeNull();
    expect(s.errors.some((e) => /^coingecko-price: .*abort/i.test(e))).toBe(true);
    expect(s.venues).toHaveLength(2);
    expect(isComplete(s)).toBe(false);
  });

  it("is incomplete when no street rate arrives at all", async () => {
    const fail = () => Promise.resolve(new Response("down", { status: 503 }));
    const { impl } = fakeFetch({ tickers: fail, luno: fail });
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.errors).toEqual(["coingecko-tickers: HTTP 503", "luno-tickers: HTTP 503"]);
    expect(isComplete(s)).toBe(false);
  });

  it("records 200 responses that carry no usable data", async () => {
    const { impl } = fakeFetch({
      tickers: () => ok({ status: { error_code: 429, error_message: "rate limited" } }),
      price: () => ok({ status: { error_code: 429 } }),
      luno: () => ok({ error: "too many requests", error_code: "ErrTooManyRequests" }),
    });
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.errors).toEqual([
      "coingecko-tickers: no USDT/NGN ticker",
      "coingecko-price: no baseline",
      "coingecko-price: no cNGN",
      "luno-tickers: no USDTNGN row",
    ]);
    expect(isComplete(s)).toBe(false);
  });

  it("flags a missing USDT/NGN ticker even when Luno's fallback keeps the snapshot complete", async () => {
    const { impl } = fakeFetch({ tickers: () => ok({ name: "Luno", tickers: [] }) });
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {} });
    expect(s.errors).toEqual(["coingecko-tickers: no USDT/NGN ticker"]);
    expect(isComplete(s)).toBe(true);
  });

  it("times out a hanging upstream and keeps the others", async () => {
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/simple/price")) {
        return new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
        });
      }
      if (url.includes("/exchanges/")) return new Response(JSON.stringify(cgTickers));
      return new Response(JSON.stringify(lunoTickers));
    }) as typeof fetch;
    const s = await collectSnapshot("vercel", { now: NOW, fetchImpl: impl, env: {}, timeoutMs: 50 });
    expect(s.errors).toEqual(["coingecko-price: TimeoutError"]);
    expect(s.venues).toHaveLength(2);
    expect(s.luno).toHaveLength(2);
    expect(s.official).toBeNull();
  });

  it("sends the CoinGecko key header from env", async () => {
    const seen: Record<string, string>[] = [];
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("coingecko")) seen.push(Object.fromEntries(new Headers(init?.headers).entries()));
      if (url.includes("/exchanges/")) return new Response(JSON.stringify(cgTickers));
      if (url.includes("/simple/")) return new Response(JSON.stringify(cgPrice));
      return new Response(JSON.stringify(lunoTickers));
    }) as typeof fetch;
    await collectSnapshot("vercel", {
      now: NOW,
      fetchImpl: impl,
      env: { COINGECKO_API_PLAN: "demo", COINGECKO_API_KEY: "k" },
    });
    expect(seen).toHaveLength(2);
    expect(seen.every((h) => h["x-cg-demo-api-key"] === "k")).toBe(true);
  });
});
