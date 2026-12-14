import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayNav } from "../app/components/DayNav";
import { Hero } from "../app/components/Hero";
import { Footer } from "../app/components/Sheet";
import type { Rates } from "../lib/rates/pick";

const latest = { ts: Date.UTC(2026, 11, 14, 7, 25), street: 1495.05, official: 1375.06, premium: 8.726 };
const rates: Rates = { points: [latest], latest, compare: null };

describe("DayNav", () => {
  it("links the day before and greys out tomorrow", () => {
    const html = renderToString(<DayNav prev="2026-12-13" next={null} upcoming={{ iso: "2026-12-15", begun: false }} />);
    expect(html).toMatch(/<a[^>]*href="\/d\/2026-12-13"[^>]*>← Sun 13 Dec<\/a>/);
    expect(html).toMatch(/<span[^>]*aria-disabled="true"[^>]*>Tue 15 Dec<\/span>/);
    expect(html).toContain('title="Tomorrow’s page appears at midnight"');
  });

  it("links the next day on a past day, with no day before when it has no data", () => {
    const html = renderToString(<DayNav prev={null} next="2026-12-15" upcoming={null} />);
    expect(html).not.toContain("←");
    expect(html).toMatch(/<a[^>]*href="\/d\/2026-12-15"[^>]*>Tue 15 Dec →<\/a>/);
  });
});

describe("Hero", () => {
  it("speaks in the past on a past day", () => {
    const html = renderToString(<Hero rates={rates} isToday={false} />);
    expect(html).toContain("That day a dollar cost");
    expect(html).toContain("That was");
    expect(html).not.toContain("Today");
  });

  it("speaks in the present today", () => {
    const html = renderToString(<Hero rates={rates} isToday />);
    expect(html).toContain("Today a dollar costs");
    expect(html).toContain("That’s");
  });
});

describe("DayNav after midnight", () => {
  it("says the day that has begun appears with its first rate, not at midnight", () => {
    const html = renderToString(<DayNav prev="2026-12-13" next={null} upcoming={{ iso: "2026-12-15", begun: true }} />);
    expect(html).toMatch(/<span[^>]*aria-disabled="true"[^>]*>Tue 15 Dec<\/span>/);
    expect(html).toContain("title=\"Today’s page appears with its first rate\"");
    expect(html).not.toContain("at midnight");
  });
});

describe("Footer", () => {
  it("names Luno's own API as the street rate's fallback and CoinGecko's on-chain API for the pool", () => {
    const html = renderToString(<Footer />);
    expect(html).toContain("Luno’s own API");
    expect(html).toContain("CoinGecko’s on-chain API");
    expect(html).not.toContain("on GeckoTerminal");
  });
});
