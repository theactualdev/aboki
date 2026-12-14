import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PremiumChart } from "../app/components/PremiumChart";
import { buildViews } from "../lib/chart/views";
import type { DayPoint } from "../lib/rates/cngn";
import type { RatePoint } from "../lib/rates/snapshots";

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 14, 7, 25);
const cngn: DayPoint[] = [
  { day: "2026-11-09", premium: 2.4 },
  { day: "2026-11-17", premium: 6.64 },
  { day: "2026-12-14", premium: 6.5 },
];
const pt = (hoursAgo: number, premium: number): RatePoint => ({
  ts: NOW - hoursAgo * H,
  street: 1375 * (1 + premium / 100),
  official: 1375,
  premium,
});
const points = [pt(30, 8.4), pt(0, 8.73)];

// The server can't know how wide the chart's box will be. Its markup must fit any box,
// so the page doesn't jump when the browser measures the box and redraws.
describe("PremiumChart before it has measured its box", () => {
  const render = (withCngn: boolean) =>
    renderToString(
      <PremiumChart
        views={buildViews(withCngn ? cngn : [], points, points[1])}
        initial="90d"
        collectedSince="since 13 December"
      />,
    );

  it("scales the drawing to its box instead of fixing it at phone width", () => {
    const svg = render(true).match(/<svg[^>]*>/)?.[0] ?? "";
    expect(svg).toContain('viewBox="0 0 318 206"');
    expect(svg).not.toMatch(/\swidth="\d+"/);
    expect(svg).not.toMatch(/\sheight="\d+"/);
  });

  it("marks the box unmeasured so CSS reserves the right height for its width", () => {
    expect(render(true)).toMatch(/class="chart-box unmeasured"/);
  });

  it("leaves the missing-history message's height to CSS too", () => {
    const html = render(false);
    expect(html).toContain("chart-fallback");
    expect(html).not.toMatch(/min-height:\s*\d+px/);
  });
});

describe("PremiumChart's spoken summary", () => {
  const say = (initial: "90d" | "48h", isToday?: boolean) =>
    renderToString(
      <PremiumChart
        views={buildViews(cngn, points, points[1])}
        initial={initial}
        collectedSince="since 13 Dec"
        isToday={isToday}
      />,
    );

  it("speaks in the past on a past day", () => {
    expect(say("90d", false)).toContain("Luno’s street premium that day was 8.73%");
    expect(say("48h", false)).toContain("8.73% at the end");
    expect(say("90d", false)).not.toMatch(/today|now\./);
  });

  it("says today and now on today's page", () => {
    expect(say("90d")).toContain("street premium today is 8.73%");
    expect(say("48h")).toContain("8.73% now");
  });
});

describe("PremiumChart without CoinGecko's cNGN history", () => {
  it("doesn't describe a grey line it can't draw", () => {
    const html = renderToString(
      <PremiumChart views={buildViews(null, points, points[1])} initial="90d" collectedSince="since 13 December" />,
    );
    expect(html).toContain("didn’t load just now");
    expect(html).not.toContain("The grey line");
  });
});
