import { describe, expect, it } from "vitest";
import { readThrough, type StashRedis } from "../lib/rates/stash";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 14, 13, 0);

function memory(initial: Record<string, unknown> = {}) {
  const store = new Map<string, unknown>(Object.entries(initial));
  const writes: string[] = [];
  const redis: StashRedis = {
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, v) {
      writes.push(key);
      store.set(key, JSON.parse(v));
      return "OK";
    },
  };
  return { redis, store, writes };
}

const fetchOnce = <T>(value: T | null) => {
  let calls = 0;
  const fn = async () => {
    calls++;
    return value;
  };
  return { fn, calls: () => calls };
};

describe("readThrough", () => {
  it("uses a fresh stored value without fetching", async () => {
    const m = memory({ k: { at: NOW - 10 * 60_000, value: [1] } });
    const f = fetchOnce([2]);
    expect(await readThrough(m.redis, "k", { maxAgeMs: HOUR, now: NOW, fetch: f.fn })).toEqual([1]);
    expect(f.calls()).toBe(0);
  });

  it("fetches and stores when the stored value is older than maxAge", async () => {
    const m = memory({ k: { at: NOW - 2 * HOUR, value: [1] } });
    expect(await readThrough(m.redis, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => [2] })).toEqual([2]);
    expect(m.store.get("k")).toEqual({ at: NOW, value: [2] });
  });

  it("falls back to the stored value, however old, when the fetch fails", async () => {
    const m = memory({ k: { at: NOW - 30 * HOUR, value: [1] } });
    expect(await readThrough(m.redis, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => null })).toEqual([1]);
    expect(m.writes).toEqual([]);
  });

  it("returns null when nothing is stored and the fetch fails", async () => {
    const m = memory();
    expect(await readThrough(m.redis, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => null })).toBeNull();
  });

  it("prefers a stored complete value over a fresh partial one, and doesn't store the partial", async () => {
    const m = memory({ k: { at: NOW - 2 * HOUR, value: { a: 1, b: 2 } } });
    const got = await readThrough(m.redis, "k", {
      maxAgeMs: HOUR,
      now: NOW,
      fetch: async () => ({ a: 3, b: null }),
      complete: (v) => v.b !== null,
    });
    expect(got).toEqual({ a: 1, b: 2 });
    expect(m.writes).toEqual([]);
  });

  it("returns a partial value when there is nothing better", async () => {
    const m = memory();
    const got = await readThrough(m.redis, "k", {
      maxAgeMs: HOUR,
      now: NOW,
      fetch: async () => ({ a: 3, b: null }),
      complete: (v) => v.b !== null,
    });
    expect(got).toEqual({ a: 3, b: null });
    expect(m.writes).toEqual([]);
  });

  it("reads a value stored as a JSON string", async () => {
    const m = memory({ k: JSON.stringify({ at: NOW, value: "x" }) });
    expect(await readThrough(m.redis, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => "y" })).toBe("x");
  });

  it("doesn't try to store into a Redis that just failed the read, so a dead store costs one wait, not two", async () => {
    const writes: string[] = [];
    const down: StashRedis = {
      get: async () => {
        throw new Error("timed out");
      },
      set: async (key) => {
        writes.push(key);
        return "OK";
      },
    };
    expect(await readThrough(down, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => 7 })).toBe(7);
    expect(writes).toEqual([]);
  });

  it("just fetches without Redis, or when Redis fails", async () => {
    expect(await readThrough(null, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => 5 })).toBe(5);
    const broken: StashRedis = {
      get: async () => {
        throw new Error("down");
      },
      set: async () => {
        throw new Error("down");
      },
    };
    expect(await readThrough(broken, "k", { maxAgeMs: HOUR, now: NOW, fetch: async () => 6 })).toBe(6);
  });
});
