import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLife = vi.fn();
const getRedis = vi.fn();
vi.mock("next/cache", () => ({ cacheLife: (...a: unknown[]) => cacheLife(...a) }));
vi.mock("../lib/collector/store", () => ({
  KEYS: { snapshots: "s", points: "p", pointsSince: "ps", cngnHistory: "c", solana: "o" },
  getRedis: () => getRedis(),
}));
vi.mock("../lib/rates/cngn", () => ({ fetchCngnHistory: async () => null }));
vi.mock("../lib/rates/solana", () => ({ fetchSolana: async () => ({ usdc: null, usdt: null, pool: null }) }));

const { loadCngn, loadDay, loadHome, loadSolana } = await import("../lib/rates/load");

const BRIEF = { stale: 30, revalidate: 1, expire: 300 };
const wat = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo - 1, d, h - 1, mi);
const snap = (ts: number) => ({
  v: 1,
  ts,
  bucket: ts,
  source: "vercel",
  venues: [{ base: "USDT", last: 1495 }],
  luno: [],
  official: { usdtNgn: 1375 },
  errors: [],
});
/** Snapshots under the snapshot key; no compact points yet. */
const store = (members: unknown[]) => ({
  get: async () => null,
  zrange: async (key: string) => (key === "s" ? members : []),
});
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

describe("loadHome", () => {
  it("keeps the store-didn't-answer home page only briefly", async () => {
    getRedis.mockReturnValue(down);
    expect(await loadHome()).toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith(BRIEF);
  });

  it("knows the date the page was built on, so just after midnight it can tell the next day has begun", async () => {
    vi.setSystemTime(wat(2026, 12, 15, 0, 3));
    getRedis.mockReturnValue(store([snap(wat(2026, 12, 14, 23, 55))]));
    const day = await loadHome();
    expect(day?.iso).toBe("2026-12-14");
    expect(day?.today).toBe("2026-12-15");
    expect(day?.isToday).toBe(true);
  });
});

describe("loadDay caching", () => {
  const members = [snap(wat(2026, 12, 13, 23, 40)), snap(wat(2026, 12, 14, 0, 2))];

  it("keeps a past day only for minutes just after its midnight, when its last write may still land", async () => {
    vi.setSystemTime(wat(2026, 12, 14, 0, 5));
    getRedis.mockReturnValue(store(members));
    expect((await loadDay("2026-12-13")).kind).toBe("day");
    expect(cacheLife).toHaveBeenLastCalledWith("minutes");
  });

  it("keeps a settled past day for days", async () => {
    vi.setSystemTime(wat(2026, 12, 14, 12, 0));
    getRedis.mockReturnValue(store(members));
    await loadDay("2026-12-13");
    expect(cacheLife).toHaveBeenLastCalledWith("days");
  });
});

describe("hourly upstreams that fail", () => {
  it("keeps a missing cNGN history only briefly, without throwing inside the cache", async () => {
    getRedis.mockReturnValue(null);
    expect(await loadCngn()).toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith(BRIEF);
  });

  it("keeps missing Solana figures only briefly", async () => {
    getRedis.mockReturnValue(null);
    expect(await loadSolana()).toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith(BRIEF);
  });
});
