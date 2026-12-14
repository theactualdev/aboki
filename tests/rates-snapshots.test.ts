import { describe, expect, it } from "vitest";
import { compareWith, ratePoints, toRatePoint, type RatePoint } from "../lib/rates/snapshots";
import type { Snapshot, Venue } from "../lib/collector/types";

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 14, 7, 25);

const venue = (last: number): Venue => ({
  exchange: "Luno",
  base: "USDT",
  target: "NGN",
  last,
  volumeBase: 1000,
  volumeUsd: 1000,
  convertedLastUsd: null,
  spreadPct: null,
  lastTradedAt: null,
  isStale: false,
  isAnomaly: false,
});

const official = (usdtNgn: number) => ({ usdtNgn, usdcNgn: usdtNgn, usdtUsd: 1, usdcUsd: 1, updatedAt: 0 });

const snap = (over: Partial<Snapshot> = {}): Snapshot => ({
  v: 1,
  ts: T0,
  bucket: T0,
  source: "vercel",
  venues: [venue(1495.05)],
  luno: [],
  official: official(1375.06),
  cngn: null,
  errors: [],
  ...over,
});

describe("toRatePoint", () => {
  it("reads Luno's USDT ticker and the official rate into a premium", () => {
    const p = toRatePoint(snap());
    expect(p).not.toBeNull();
    expect(p!.street).toBe(1495.05);
    expect(p!.official).toBe(1375.06);
    expect(p!.premium.toFixed(2)).toBe("8.73");
  });

  it("falls back to Luno's own USDTNGN last trade", () => {
    const p = toRatePoint(
      snap({
        venues: [],
        luno: [{ pair: "USDTNGN", bid: 1490, ask: 1500, lastTrade: 1494, volume24h: 1, ts: T0, status: "ACTIVE" }],
      }),
    );
    expect(p?.street).toBe(1494);
  });

  it("returns null without an official rate or a street rate", () => {
    expect(toRatePoint(snap({ official: null }))).toBeNull();
    expect(toRatePoint(snap({ venues: [] }))).toBeNull();
  });
});

describe("ratePoints", () => {
  it("parses string and object members and sorts them by time", () => {
    const a = snap({ ts: T0, bucket: T0 });
    const b = snap({ ts: T0 - H, bucket: T0 - H, venues: [venue(1490)] });
    const pts = ratePoints([JSON.stringify(a), b]);
    expect(pts.map((p) => p.ts)).toEqual([T0 - H, T0]);
  });

  it("keeps one point per bucket, preferring the vercel source", () => {
    const laptop = snap({ source: "laptop", ts: T0 + 1000, venues: [venue(1400)] });
    const vercel = snap({ source: "vercel", ts: T0 + 2000 });
    const pts = ratePoints([laptop, vercel]);
    expect(pts).toHaveLength(1);
    expect(pts[0].street).toBe(1495.05);
  });

  it("prefers a complete snapshot over an incomplete one in the same bucket", () => {
    const broken = snap({ source: "vercel", official: null });
    const ok = snap({ source: "laptop" });
    const pts = ratePoints([broken, ok]);
    expect(pts).toHaveLength(1);
    expect(pts[0].street).toBe(1495.05);
  });

  it("skips members it can't read", () => {
    expect(ratePoints(["not json", 42, null, { v: 2 }])).toEqual([]);
  });
});

describe("compareWith", () => {
  const pt = (ts: number): RatePoint => ({ ts, street: 1, official: 1, premium: 0 });

  it("picks the point nearest 24 hours before the latest", () => {
    const pts = [pt(T0 - 30 * H), pt(T0 - 24.2 * H), pt(T0 - 20 * H), pt(T0)];
    expect(compareWith(pts, pts[3])?.ts).toBe(T0 - 24.2 * H);
  });

  it("falls back to the oldest point when history is shorter than 12 hours", () => {
    const pts = [pt(T0 - 9 * H), pt(T0 - 2 * H), pt(T0)];
    expect(compareWith(pts, pts[2])?.ts).toBe(T0 - 9 * H);
  });

  it("returns null when there is only the latest point", () => {
    expect(compareWith([pt(T0)], pt(T0))).toBeNull();
  });
});
