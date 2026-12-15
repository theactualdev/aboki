import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PremiumChart } from "../app/components/PremiumChart";
import { buildViews, type Range } from "../lib/chart/views";
import type { DayPoint, HourPoint } from "../lib/rates/cngn";
import type { RatePoint } from "../lib/rates/snapshots";

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 14, 7, 25);
const daily: DayPoint[] = [
  { day: "2026-11-09", premium: 2.4 },
  { day: "2026-11-17", premium: 6.64 },
  { day: "2026-12-14", premium: 6.5 },
];
const hourly: HourPoint[] = Array.from({ length: 72 }, (_, i) => ({ t: NOW - (72 - i) * H, premium: 7 + (i % 2) / 10 }));
const history = { daily, hourly };
const pt = (hoursAgo: number, premium: number): RatePoint => ({
  ts: NOW - hoursAgo * H,
  street: 1375 * (1 + premium / 100),
  official: 1375,
  premium,
});
const points = [pt(30, 8.4), pt(0, 8.73)];

const RED = 'stroke="#C8102E"';
const GREY = 'stroke="#8B8D98"';

const draw = (initial: Range, opts: { withHistory?: boolean; isToday?: boolean } = {}) =>
  renderToString(
    <PremiumChart
      views={buildViews(opts.withHistory === false ? null : history, points, points[1])}
      initial={initial}
      collectedSince="since 13 December"
      isToday={opts.isToday}
    />,
  );

// The server can't know how wide the chart's box will be. Its markup must fit any box,
// so the page doesn't jump when the browser measures the box and redraws.
describe("PremiumChart before it has measured its box", () => {
  it("scales the drawing to its box instead of fixing it at phone width", () => {
    const svg = draw("90d").match(/<svg[^>]*>/)?.[0] ?? "";
    expect(svg).toContain('viewBox="0 0 318 206"');
    expect(svg).not.toMatch(/\swidth="\d+"/);
    expect(svg).not.toMatch(/\sheight="\d+"/);
  });

  it("marks the box unmeasured so CSS reserves the right height for its width", () => {
    expect(draw("90d")).toMatch(/class="chart-box unmeasured"/);
  });

  it("leaves the missing-history message's height to CSS too", () => {
    const html = draw("90d", { withHistory: false });
    expect(html).toContain("chart-fallback");
    expect(html).not.toMatch(/min-height:\s*\d+px/);
  });
});

describe("PremiumChart draws the same chart in every range", () => {
  it.each(["48h", "7d", "90d"] as const)("%s: the red street line and the grey on-chain line", (range) => {
    const html = draw(range);
    expect(html.match(/<path[^>]*>/g)?.some((p) => p.includes(RED))).toBe(true);
    expect(html.match(/<path[^>]*>/g)?.some((p) => p.includes(GREY))).toBe(true);
    expect(html).toContain("street");
    expect(html).toContain("on-chain");
  });

  it("explains both lines in every range, saying how often the grey one has a point", () => {
    for (const range of ["48h", "7d", "90d"] as const) {
      const html = draw(range);
      expect(html, range).toContain("The red line is Luno’s street rate");
      expect(html, range).toContain("The grey line is the on-chain naira rate (cNGN on Solana)");
    }
    expect(draw("48h")).toContain("one point an hour");
    expect(draw("90d")).toContain("one point a day");
  });
});

describe("PremiumChart's spoken summary", () => {
  it("speaks in the past on a past day", () => {
    expect(draw("90d", { isToday: false })).toContain("Luno’s street premium that day was 8.73%");
    expect(draw("48h", { isToday: false })).toContain("Luno’s street premium that day was 8.73%");
    expect(draw("90d", { isToday: false })).not.toMatch(/today|now\./);
  });

  it("says today on today's page, and reads the on-chain line too", () => {
    expect(draw("90d")).toContain("Luno’s street premium today is 8.73%");
    expect(draw("48h")).toContain("Luno’s street premium today is 8.73%");
    expect(draw("48h")).toMatch(/On-chain cNGN: 7\.\d0% at the start, 7\.\d0% at the end/);
  });
});

describe("PremiumChart without CoinGecko's cNGN history", () => {
  it("says the 90-day view didn't load instead of describing a grey line it can't draw", () => {
    const html = draw("90d", { withHistory: false });
    expect(html).toContain("didn’t load just now");
    expect(html).not.toContain("The grey line");
  });

  it("still draws the street line in the 48-hour view, and only describes that", () => {
    const html = draw("48h", { withHistory: false });
    expect(html.match(/<path[^>]*>/g)?.some((p) => p.includes(RED))).toBe(true);
    expect(html).toContain("The red line is Luno’s street rate");
    expect(html).not.toContain("The grey line");
  });
});
