import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLife = vi.fn();
const getRedis = vi.fn();
vi.mock("next/cache", () => ({ cacheLife: (...a: unknown[]) => cacheLife(...a) }));
vi.mock("../lib/collector/store", () => ({
  KEYS: { snapshots: "s", cngnHistory: "c", solana: "o" },
  getRedis: () => getRedis(),
}));

const { loadDay, loadRates } = await import("../lib/rates/load");

const BRIEF = { stale: 30, revalidate: 1, expire: 300 };
const down = { zrange: () => Promise.reject(new Error("unreachable")) };

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 14, 12), toFake: ["Date"] });
  cacheLife.mockClear();
  getRedis.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("loadDay", () => {
  it("answers missing for a day before collection without asking Redis", async () => {
    getRedis.mockReturnValue(down);
    expect(await loadDay("2026-12-12")).toEqual({ kind: "missing" });
    expect(getRedis).not.toHaveBeenCalled();
  });

  it("answers missing for a malformed date without asking Redis", async () => {
    expect(await loadDay("2026-02-30")).toEqual({ kind: "missing" });
    expect(getRedis).not.toHaveBeenCalled();
  });

  it("keeps an unavailable answer only briefly, so an outage page isn't cached for long", async () => {
    getRedis.mockReturnValue(down);
    expect(await loadDay("2026-12-14")).toEqual({ kind: "unavailable" });
    expect(cacheLife).toHaveBeenLastCalledWith(BRIEF);
  });
});

describe("loadRates", () => {
  it("keeps the store-didn't-answer home page only briefly", async () => {
    getRedis.mockReturnValue(down);
    expect(await loadRates()).toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith(BRIEF);
  });
});
