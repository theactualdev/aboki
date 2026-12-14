import { describe, expect, it } from "vitest";
import { buildViews } from "../lib/chart/views";
import type { DayPoint } from "../lib/rates/cngn";
import type { RatePoint } from "../lib/rates/snapshots";

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 14, 7, 25);

const cngn: DayPoint[] = [
  { day: "2026-11-08", premium: 2.26 },
  { day: "2026-11-09", premium: 2.4 },
  { day: "2026-11-12", premium: 4.91 },
  { day: "2026-11-17", premium: 6.64 },
  { day: "2026-12-14", premium: 6.5 },
];

const pt = (hoursAgo: number, premium: number): RatePoint => ({
  ts: NOW - hoursAgo * H,
  street: 1375.06 * (1 + premium / 100),
  official: 1375.06,
  premium,
});

const points = [pt(100, 8.1), pt(47, 8.4), pt(2, 8.6), pt(0, 8.73)];
const latest = points.at(-1)!;

describe("buildViews", () => {
  it("draws cNGN daily in the 90-day view, with today's street rate as the dot", () => {
    const v = buildViews(cngn, points, latest)["90d"];
    expect(v.series).toHaveLength(5);
    expect(v.series[0]).toEqual({ t: Date.UTC(2026, 10, 8, 12), v: 2.26 });
    expect(v.dot).toEqual({ t: NOW, v: 8.73 });
    expect(v.endLabel).toBe("6.50% on-chain");
    expect(v.max).toBe(10);
    expect(v.ticks.map((t) => t.label)).toEqual(["8 Nov", "20 Nov", "2 Dec", "14 Dec"]);
  });

  it("reads the 9–17 Nov band's percentages from the series", () => {
    const band = buildViews(cngn, points, latest)["90d"].band;
    expect(band?.label).toBe("9–17 Nov");
    expect(band?.detail).toBe("2.40% to 6.64%");
    expect(band?.from).toBe(Date.UTC(2026, 10, 9, 12));
    expect(band?.to).toBe(Date.UTC(2026, 10, 17, 12));
  });

  it("leaves the band out when one of its days is missing", () => {
    const v = buildViews(cngn.filter((d) => d.day !== "2026-11-09"), points, latest)["90d"];
    expect(v.band).toBeUndefined();
  });

  it("draws the collected street rate in the 48-hour view, dropping older points", () => {
    const v = buildViews(cngn, points, latest)["48h"];
    expect(v.series.map((p) => p.v)).toEqual([8.4, 8.6, 8.73]);
    expect(v.t1).toBe(NOW);
    expect(v.t0).toBe(NOW - 48 * H);
    expect(v.endLabel).toBe("8.73% street");
    expect(v.band).toBeUndefined();
    expect(v.ticks.map((t) => t.label)).toEqual(["Sat 08:25", "Sun 08:25", "Mon 08:25"]);
  });

  it("fits the street views' axis to the data in half-point steps", () => {
    const v = buildViews(cngn, points, latest)["48h"];
    expect(v.min).toBe(8);
    expect(v.max).toBe(9);
    expect(buildViews(cngn, points, latest)["90d"].min).toBe(0);
  });

  it("starts a street view at the first collected point when history is shorter than the window", () => {
    const short = [pt(14, 8.5), pt(0, 8.73)];
    const v = buildViews(cngn, short, short[1])["48h"];
    expect(v.t0).toBe(NOW - 14 * H);
  });

  it("keeps a week of points in the 7-day view", () => {
    expect(buildViews(cngn, points, latest)["7d"].series).toHaveLength(4);
  });

  it("still gives street views when the cNGN history is missing", () => {
    const views = buildViews(null, points, latest);
    expect(views["90d"].series).toEqual([]);
    expect(views["48h"].series).toHaveLength(3);
  });
});
