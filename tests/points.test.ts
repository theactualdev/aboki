import { describe, expect, it } from "vitest";
import { KEYS, pointMember, saveSnapshot, type RedisLike } from "../lib/collector/store";
import type { Snapshot } from "../lib/collector/types";
import { readPoints } from "../lib/rates/points";
import { ratePoints } from "../lib/rates/snapshots";

const M5 = 300_000;
const T0 = Date.UTC(2026, 11, 14, 7, 25);

const snap = (ts: number, source: "vercel" | "laptop" = "vercel", street: number | null = 1495.05): Snapshot => ({
  v: 1,
  ts,
  bucket: Math.floor(ts / M5) * M5,
  source,
  venues:
    street === null
      ? []
      : [
          {
            exchange: "Luno",
            base: "USDT",
            target: "NGN",
            last: street,
            volumeBase: 1,
            volumeUsd: 1,
            convertedLastUsd: null,
            spreadPct: null,
            lastTradedAt: null,
            isStale: false,
            isAnomaly: false,
          },
        ],
  luno: [],
  official: { usdtNgn: 1375.06, usdcNgn: 1375.06, usdtUsd: 1, usdcUsd: 1, updatedAt: 0 },
  cngn: null,
  errors: [],
});

describe("pointMember", () => {
  it("keeps only what the page draws: time, bucket, source and the two rates", () => {
    const m = JSON.parse(pointMember(snap(T0))!);
    expect(m).toEqual({ p: 1, ts: T0, bucket: snap(T0).bucket, source: "vercel", street: 1495.05, official: 1375.06 });
  });

  it("has no point for a snapshot without a street rate", () => {
    expect(pointMember(snap(T0, "vercel", null))).toBeNull();
  });
});

describe("saveSnapshot", () => {
  it("also writes the compact point, scored by time, under aboki:points", async () => {
    const added: { key: string; score: number; member: string }[] = [];
    const redis: RedisLike = {
      zadd: async (key, m) => added.push({ key, ...m }),
      set: async () => "OK",
      zcard: async () => 0,
      get: async () => null,
    };
    await saveSnapshot(redis, snap(T0));
    await saveSnapshot(redis, snap(T0 + M5, "vercel", null));
    expect(KEYS.points).toBe("aboki:points");
    expect(added.filter((a) => a.key === KEYS.points)).toEqual([{ key: KEYS.points, score: T0, member: pointMember(snap(T0)) }]);
    expect(added.filter((a) => a.key === KEYS.snapshots)).toHaveLength(2);
  });
});

describe("ratePoints with compact points", () => {
  it("reads compact points like snapshots, one per bucket, preferring the deployed collector", () => {
    const pts = ratePoints([
      snap(T0, "laptop", 1490),
      JSON.parse(pointMember(snap(T0 + 20_000, "vercel", 1495))!),
      pointMember(snap(T0 + M5, "laptop", 1496)),
    ]);
    expect(pts.map((p) => p.street)).toEqual([1495, 1496]);
    expect(pts[0].premium).toBeCloseTo((1495 / 1375.06 - 1) * 100, 6);
  });
});

describe("saveSnapshot marks when compact points began", () => {
  const recorder = () => {
    const sets: { key: string; v: string; opts?: unknown }[] = [];
    const redis: RedisLike = {
      zadd: async () => 1,
      set: async (key, v, opts) => sets.push({ key, v, opts }),
      zcard: async () => 0,
      get: async () => null,
    };
    return { redis, sets };
  };

  it("the deployed collector sets the mark, only if it isn't set yet", async () => {
    const { redis, sets } = recorder();
    await saveSnapshot(redis, snap(T0), { live: true });
    expect(sets.filter((x) => x.key === KEYS.pointsSince)).toEqual([{ key: KEYS.pointsSince, v: String(T0), opts: { nx: true } }]);
  });

  it("a laptop run or an import never sets it", async () => {
    const { redis, sets } = recorder();
    await saveSnapshot(redis, snap(T0, "laptop"));
    await saveSnapshot(redis, snap(T0));
    expect(sets.some((x) => x.key === KEYS.pointsSince)).toBe(false);
  });

  it("writes nothing else when the point write fails, so no reading is stored where pages can't see it", async () => {
    const written: string[] = [];
    const redis: RedisLike = {
      zadd: async (key) => {
        if (key === KEYS.points) throw new Error("connection reset");
        return written.push(key);
      },
      set: async (key) => written.push(key),
      zcard: async () => 0,
      get: async () => null,
    };
    await expect(saveSnapshot(redis, snap(T0), { live: true })).rejects.toThrow("connection reset");
    expect(written).toEqual([]);
  });

  it("isn't set by a reading with no point", async () => {
    const { redis, sets } = recorder();
    await saveSnapshot(redis, snap(T0, "vercel", null), { live: true });
    expect(sets.some((x) => x.key === KEYS.pointsSince)).toBe(false);
  });
});

/** A sorted-set store that records which ranges were read, with an optional points mark. */
function zstore(sets: Record<string, { score: number; member: unknown }[]>, since: number | null = null) {
  const reads: { key: string; min: number | string; max: number | string }[] = [];
  return {
    reads,
    async get(key: string) {
      return key === KEYS.pointsSince ? since : null;
    },
    async zrange(key: string, min: number | string, max: number | string) {
      reads.push({ key, min, max });
      const lo = Number(min);
      const hi = max === "+inf" ? Infinity : Number(max);
      return (sets[key] ?? []).filter((e) => e.score >= lo && e.score <= hi).map((e) => e.member);
    },
  };
}

describe("readPoints", () => {
  const snaps = [0, 1, 2, 3].map((i) => snap(T0 + i * M5));
  const asSet = (xs: Snapshot[]) => xs.map((s) => ({ score: s.ts, member: s }));
  const asPoints = (xs: Snapshot[]) => xs.map((s) => ({ score: s.ts, member: JSON.parse(pointMember(s)!) }));

  it("reads every full snapshot until the deployed collector has marked where points began", async () => {
    const r = zstore({ [KEYS.snapshots]: asSet(snaps) });
    expect(ratePoints(await readPoints(r, T0, "+inf"))).toHaveLength(4);
  });

  it("doesn't lose readings to a stray early point, from a laptop run or an import before the deploy", async () => {
    const r = zstore({ [KEYS.snapshots]: asSet(snaps), [KEYS.points]: asPoints([snap(T0 + M5, "laptop")]) });
    expect(ratePoints(await readPoints(r, T0, "+inf")).map((p) => p.ts)).toEqual(snaps.map((s) => s.ts));
  });

  it("reads full snapshots only for the time before the mark", async () => {
    const r = zstore({ [KEYS.snapshots]: asSet(snaps), [KEYS.points]: asPoints(snaps.slice(2)) }, snaps[2].ts);
    expect(ratePoints(await readPoints(r, T0, "+inf")).map((p) => p.ts)).toEqual(snaps.map((s) => s.ts));
    expect(r.reads.find((x) => x.key === KEYS.snapshots)).toEqual({ key: KEYS.snapshots, min: T0, max: snaps[2].ts - 1 });
  });

  it("skips the snapshot read when the whole window is after the mark", async () => {
    const r = zstore({ [KEYS.points]: asPoints(snaps) }, T0 - 1);
    expect(ratePoints(await readPoints(r, T0, T0 + 3 * M5))).toHaveLength(4);
    expect(r.reads.map((x) => x.key)).toEqual([KEYS.points]);
  });
});
