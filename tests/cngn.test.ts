import { describe, expect, it } from "vitest";
import { dailyPremiums, fetchCngnHistory, hourlyPremiums } from "../lib/rates/cngn";

const at = (day: number, hour: number) => Date.UTC(2026, 10, day, hour);

describe("dailyPremiums", () => {
  it("takes one median premium per UTC day, sorted by day", () => {
    const prices: [number, number][] = [
      [at(10, 3), 0.96],
      [at(9, 1), 0.98],
      [at(9, 2), 0.97],
      [at(9, 3), 0.99],
      [at(10, 1), 0.95],
    ];
    const days = dailyPremiums(prices);
    expect(days.map((d) => d.day)).toEqual(["2026-11-09", "2026-11-10"]);
    // 9 Nov premiums: 1.01, 2.04, 3.09 → median 2.04.
    expect(days[0].premium).toBe(2.04);
    // 10 Nov, two values (4.17, 5.26): the upper middle, as the mockups did.
    expect(days[1].premium).toBe(5.26);
  });

  it("turns a cNGN price of ₦0.92 into an 8.70% premium", () => {
    expect(dailyPremiums([[at(1, 0), 0.92]])[0].premium).toBe(8.7);
  });

  it("ignores non-positive or missing prices", () => {
    expect(dailyPremiums([[at(1, 0), 0], [at(1, 1), -1]])).toEqual([]);
  });
});

describe("hourlyPremiums", () => {
  it("keeps every point as a premium to 2 decimals, in time order", () => {
    const prices: [number, number][] = [
      [at(9, 2), 0.97],
      [at(9, 1), 0.92],
    ];
    expect(hourlyPremiums(prices)).toEqual([
      { t: at(9, 1), premium: 8.7 },
      { t: at(9, 2), premium: 3.09 },
    ]);
  });

  it("ignores non-positive or missing prices", () => {
    expect(hourlyPremiums([[at(1, 0), 0], [at(1, 1), -1]])).toEqual([]);
  });
});

describe("fetchCngnHistory", () => {
  it("asks CoinGecko for 90 days of cNGN in naira and parses it", async () => {
    let asked = "";
    const fetchImpl = (async (url: string) => {
      asked = url;
      return new Response(JSON.stringify({ prices: [[at(9, 1), 0.976]] }), { status: 200 });
    }) as unknown as typeof fetch;
    const days = await fetchCngnHistory({ fetchImpl, env: {} });
    expect(asked).toContain("/coins/compliant-naira/market_chart?vs_currency=ngn&days=90");
    expect(days).toEqual({
      daily: [{ day: "2026-11-09", premium: 2.46 }],
      hourly: [{ t: at(9, 1), premium: 2.46 }],
    });
  });

  it("returns null when CoinGecko rate-limits", async () => {
    const fetchImpl = (async () => new Response("slow down", { status: 429 })) as unknown as typeof fetch;
    expect(await fetchCngnHistory({ fetchImpl, env: {} })).toBeNull();
  });

  it("returns null when the request fails", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await fetchCngnHistory({ fetchImpl, env: {} })).toBeNull();
  });
});
