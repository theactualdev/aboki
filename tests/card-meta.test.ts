import { describe, expect, it } from "vitest";
import { shareMetadata } from "../lib/card/meta";
import type { Day } from "../lib/rates/day";

const latest = { ts: Date.UTC(2026, 11, 14, 7, 25), street: 1495.05, official: 1375.06, premium: 8.726 };
const day: Day = {
  iso: "2026-12-14",
  today: "2026-12-14",
  isToday: true,
  rates: { points: [latest], latest, compare: null },
  prev: null,
  next: null,
};

describe("shareMetadata", () => {
  it("names the card image after the rate's time, so a link shared later in the day previews the newer card", () => {
    const meta = shareMetadata(day, "t", "d");
    const og = (meta.openGraph?.images as { url: string }[])[0];
    const x = (meta.twitter?.images as { url: string }[])[0];
    expect(og.url).toBe("/d/2026-12-14/card.png?at=0825");
    expect(x.url).toBe(og.url);
  });
});
