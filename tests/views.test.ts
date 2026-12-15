import { describe, expect, it } from "vitest";
import { buildViews, readAt, stops } from "../lib/chart/views";
import type { DayPoint, HourPoint } from "../lib/rates/cngn";
import type { RatePoint } from "../lib/rates/snapshots";

const H = 3_600_000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 11, 14, 7, 25);

const daily: DayPoint[] = [
  { day: "2026-11-08", premium: 2.26 },
  { day: "2026-11-09", premium: 2.4 },
  { day: "2026-11-12", premium: 4.91 },
  { day: "2026-11-17", premium: 6.64 },
  { day: "2026-12-14", premium: 6.5 },
];

// cNGN on the hour from 08:00 UTC on 6 Dec to 07:00 on 14 Dec: 7.0, 7.1, 7.2, 7.0, …
const HOURLY_FROM = Date.UTC(2026, 11, 6, 8);
const hourly: HourPoint[] = Array.from({ length: 8 * 24 }, (_, i) => ({
  t: HOURLY_FROM + i * H,
  premium: 7 + (i % 3) / 10,
}));
const history = { daily, hourly };

const pt = (hoursAgo: number, premium: number): RatePoint => ({
  ts: NOW - hoursAgo * H,
  street: 1375.06 * (1 + premium / 100),
  official: 1375.06,
  premium,
});

const points = [pt(100, 8.1), pt(47, 8.4), pt(2, 8.6), pt(0, 8.73)];
const latest = points.at(-1)!;
const RANGES = ["48h", "7d", "90d"] as const;

describe("buildViews: every range draws the same chart", () => {
  it("draws the street line and the on-chain line in every range", () => {
    const views = buildViews(history, points, latest);
    for (const r of RANGES) {
      expect(views[r].street.length, r).toBeGreaterThan(0);
      expect(views[r].onchain.length, r).toBeGreaterThan(0);
    }
  });

  it("puts every range on the same axis rule: from 0 to the next multiple of 5", () => {
    const views = buildViews(history, points, latest);
    for (const r of RANGES) expect([views[r].min, views[r].max], r).toEqual([0, 10]);
  });

  it("shares one axis across the ranges, so switching range never rescales the chart", () => {
    // Only the 90-day view holds the 11% day.
    const views = buildViews({ daily: [{ day: "2026-10-01", premium: 11 }, ...daily], hourly }, points, latest);
    for (const r of RANGES) expect([views[r].min, views[r].max], r).toEqual([0, 15]);
  });

  it("labels today's street dot and the on-chain line's end the same way in every range", () => {
    const views = buildViews(history, points, latest);
    for (const r of RANGES) {
      expect(views[r].dot, r).toEqual({ t: NOW, v: 8.73 });
      expect(views[r].dotLabel, r).toBe("8.73% street");
    }
    expect(views["48h"].onchainLabel).toBe("7.20% on-chain");
    expect(views["7d"].onchainLabel).toBe("7.20% on-chain");
    expect(views["90d"].onchainLabel).toBe("6.50% on-chain");
  });
});

describe("buildViews: each range's window", () => {
  it("48 hours: the street readings and the hourly on-chain points of the last 48 hours", () => {
    const v = buildViews(history, points, latest)["48h"];
    expect(v.street.map((p) => p.v)).toEqual([8.4, 8.6, 8.73]);
    expect(v.onchain).toHaveLength(48);
    expect(v.onchain.every((p) => p.t >= NOW - 48 * H && p.t <= NOW)).toBe(true);
    expect([v.t0, v.t1]).toEqual([NOW - 48 * H, NOW]);
    expect(v.daily).toBe(false);
    expect(v.band).toBeUndefined();
    expect(v.ticks.map((t) => t.label)).toEqual(["Sat 08:25", "Sun 08:25", "Mon 08:25"]);
  });

  it("7 days: the whole week, even though the street readings start later", () => {
    const v = buildViews(history, points, latest)["7d"];
    expect([v.t0, v.t1]).toEqual([NOW - 7 * DAY, NOW]);
    expect(v.onchain).toHaveLength(7 * 24);
    expect(v.street).toHaveLength(4);
    expect(v.daily).toBe(false);
  });

  it("90 days: cNGN one point a day, and the street line over the days collected", () => {
    const v = buildViews(history, points, latest)["90d"];
    expect(v.daily).toBe(true);
    expect(v.onchain).toHaveLength(5);
    expect(v.onchain[0]).toEqual({ t: Date.UTC(2026, 10, 8, 12), v: 2.26 });
    expect(v.street.map((p) => p.v)).toEqual([8.1, 8.4, 8.6, 8.73]);
    expect(v.ticks.map((t) => t.label)).toEqual(["8 Nov", "20 Nov", "2 Dec", "14 Dec"]);
  });

  it("reads the 9–17 Nov band's percentages from the daily series, in the 90-day view only", () => {
    const views = buildViews(history, points, latest);
    expect(views["90d"].band).toEqual({
      from: Date.UTC(2026, 10, 9, 12),
      to: Date.UTC(2026, 10, 17, 12),
      label: "9–17 Nov",
      detail: "2.40% to 6.64%",
    });
    expect(views["7d"].band).toBeUndefined();
  });

  it("leaves the band out when one of its days is missing", () => {
    const v = buildViews({ daily: daily.filter((d) => d.day !== "2026-11-09"), hourly }, points, latest)["90d"];
    expect(v.band).toBeUndefined();
  });

  it("stops the on-chain line at the page's last reading, so a past day shows no later hours", () => {
    const v = buildViews(history, points.slice(0, 3), points[2])["48h"];
    expect(v.onchain.at(-1)!.t).toBeLessThanOrEqual(NOW - 2 * H);
  });
});

describe("buildViews without CoinGecko's cNGN history", () => {
  it("still draws the street line in the 48-hour and 7-day views, and nothing on-chain", () => {
    const views = buildViews(null, points, latest);
    expect(views["48h"].street).toHaveLength(3);
    for (const r of RANGES) expect(views[r].onchain, r).toEqual([]);
    expect(views["48h"].onchainLabel).toBe("");
  });

  it("starts a view at the first collected point when that is all there is", () => {
    const short = [pt(14, 8.5), pt(0, 8.73)];
    expect(buildViews(null, short, short[1])["48h"].t0).toBe(NOW - 14 * H);
  });
});

describe("readAt: the readout when hovering", () => {
  it("snaps to the nearest point of either line and gives both lines' values there", () => {
    const v = buildViews(history, points, latest)["48h"];
    // Two hours ago there's a street reading; the on-chain point 25 minutes before it is the nearest.
    expect(readAt(v, NOW - 2 * H + 60_000)).toEqual({ t: NOW - 2 * H, street: 8.6, onchain: 7 });
  });

  it("leaves out a line with no point near that moment", () => {
    const v = buildViews(history, points, latest)["48h"];
    // 01:25 on 13 Dec: the nearest point is the on-chain one at 01:00; the street has nothing within 30 minutes.
    expect(readAt(v, NOW - 30 * H)).toEqual({ t: Date.UTC(2026, 11, 13, 1), street: null, onchain: 7.2 });
  });

  it("lists every point of both lines as a stop, in time order", () => {
    const v = buildViews(history, points, latest)["48h"];
    const all = stops(v);
    expect(all).toHaveLength(v.street.length + v.onchain.length);
    expect([...all].sort((a, b) => a - b)).toEqual(all);
  });
});

describe("buildViews: negative premiums and page weight", () => {
  it("drops the axis below 0 when a premium is negative, so the line stays in the plot", () => {
    const negative = { daily: [...daily.slice(0, 4), { day: "2026-12-14", premium: -1.2 }], hourly };
    expect(buildViews(negative, points, latest)["90d"].min).toBe(-5);
  });

  it("thins the 7-day street line to one point per 15 minutes, keeping the latest, with values to 2 decimals", () => {
    const five = Array.from({ length: 7 * 288 }, (_, i) => pt((7 * 288 - 1 - i) / 12, 8 + Math.sin(i) / 3));
    const views = buildViews(history, five, five.at(-1)!);
    const week = views["7d"].street;
    expect(week.length).toBeLessThanOrEqual(7 * 24 * 4 + 1);
    expect(week.at(-1)!.t).toBe(five.at(-1)!.ts);
    expect(week.every((p) => Math.abs(p.v * 100 - Math.round(p.v * 100)) < 1e-9)).toBe(true);
    expect(views["48h"].street.length).toBeGreaterThan(500);
    expect(views["90d"].street.length).toBeLessThan(week.length);
  });
});

describe("buildViews: thinning keeps the line's breaks", () => {
  it("breaks the 7-day street line exactly where the 5-minute readings break, and nowhere else", async () => {
    const { linePath } = await import("../lib/chart/geometry");
    const M5 = 300_000;
    const at = (d: number, h: number, mi: number) => Date.UTC(2026, 11, d, h, mi);
    // A 25-minute hole (7:05 → 7:30 on the 13th) is within the 30-minute rule and stays joined;
    // a 35-minute hole (12:00 → 12:35) is a break.
    const holes = [
      [at(13, 7, 5), at(13, 7, 30)],
      [at(13, 12, 0), at(13, 12, 35)],
    ];
    const raw: RatePoint[] = [];
    for (let ts = NOW - 7 * 24 * H + M5; ts <= NOW; ts += M5) {
      if (holes.some(([a, b]) => ts > a && ts < b)) continue;
      raw.push({ ts, street: 1495, official: 1375, premium: 8.7 });
    }
    const week = buildViews(history, raw, raw.at(-1)!)["7d"];
    const box = { w: 600, top: 20, h: 200, min: week.min, max: week.max };
    const segments = (d: string) => d.split("M").length - 1;
    expect(segments(linePath(week.street, box, week.t0, week.t1, week.streetGapMs))).toBe(2);
  });
});
