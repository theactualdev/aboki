import { describe, expect, it } from "vitest";
import { cardModel } from "../lib/card/model";
import { renderCard } from "../lib/card/render";
import type { Day } from "../lib/rates/day";

const latest = { ts: Date.UTC(2026, 11, 14, 7, 25), street: 1495.05, official: 1375.06, premium: 8.726 };
const day: Day = { iso: "2026-12-14", today: "2026-12-14", isToday: true, rates: { points: [latest], latest, compare: null }, prev: null, next: null };

describe("renderCard", () => {
  it("draws the card as a PNG", async () => {
    const res = await renderCard(cardModel(day));
    expect(res.headers.get("content-type")).toBe("image/png");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(bytes.length).toBeGreaterThan(10_000);
  }, 20_000);
});
