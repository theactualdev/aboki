import { describe, expect, it } from "vitest";
import { cardModel, cardScale, labelBox } from "../lib/card/model";
import type { Day } from "../lib/rates/day";

const wat = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo - 1, d, h - 1, mi);

const dayWith = (street: number, official: number): Day => {
  const latest = { ts: wat(2026, 12, 14, 8, 25), street, official, premium: (street / official - 1) * 100 };
  return { iso: "2026-12-14", today: "2026-12-14", isToday: true, rates: { points: [latest], latest, compare: null }, prev: null, next: null };
};

describe("cardScale", () => {
  it("uses Pick-card's window, ₦1,350 to ₦1,510 at an official ₦1,375.06", () => {
    const s = cardScale(1375.06, 1495.05);
    expect(s.offX).toBeCloseTo(175.01, 1);
    expect(s.strX).toBeCloseTo(945.95, 1);
    expect(s.bracket).toMatch(/^M175\.0 56 V36 H94[56]\.\d V56$/);
  });

  it("draws a smaller gap shorter, so cards compare day to day", () => {
    const wide = cardScale(1375.06, 1495.05);
    const narrow = cardScale(1375.06, 1391.56);
    expect(narrow.strX - narrow.offX).toBeLessThan((wide.strX - wide.offX) / 5);
  });

  it("widens the window to keep a far street rate on the strip", () => {
    const s = cardScale(1375.06, 1700);
    expect(s.strX).toBeLessThanOrEqual(1042);
    expect(s.offX).toBeGreaterThanOrEqual(14);
  });

  it("keeps equal rates on one finite point", () => {
    const s = cardScale(1400, 1400);
    expect(Number.isFinite(s.offX)).toBe(true);
    expect(s.offX).toBe(s.strX);
  });

  it("puts a street rate below the official to its left", () => {
    const s = cardScale(1400, 1390);
    expect(s.strX).toBeLessThan(s.offX);
  });
});

describe("cardModel", () => {
  it("writes the card's lines for a day", () => {
    const m = cardModel(dayWith(1495.05, 1375.06));
    expect(m.dateLine).toBe("Monday 14 December 2026, 08:25 WAT");
    expect(m.rate).toBe("₦1,495.05");
    expect(m.ring).toBe("8.73% above");
    expect(m.rest).toBe("the official ₦1,375.06");
    expect(m.gap).toBe("₦119.99 gap per dollar");
    expect(m.url).toBe("aboki-ten.vercel.app/d/2026-12-14");
  });

  it("says below when the street is cheaper", () => {
    const m = cardModel(dayWith(1358.56, 1375.06));
    expect(m.ring).toBe("1.20% below");
    expect(m.gap).toBe("₦16.50 gap per dollar");
  });
});

describe("labelBox", () => {
  it("centres the gap label on its bracket when there's room", () => {
    const b = labelBox(528, "₦119.99 gap per dollar");
    expect(b.left + b.width / 2).toBeCloseTo(528, 5);
  });

  it("sizes the box to the label, so near the left edge it sits as close to the bracket as the strip allows", () => {
    const b = labelBox(40, "₦1.20 gap per dollar");
    expect(b.left).toBe(0);
    expect(b.width).toBeGreaterThan(280); // the label is ~280 px at 26 px
    expect(b.width).toBeLessThan(330);
    expect(b.left + b.width / 2 - 40).toBeLessThan(130);
  });

  it("keeps the box inside the strip at the right edge", () => {
    const b = labelBox(1050, "₦300.00 gap per dollar");
    expect(b.left + b.width).toBe(1056);
  });
});
