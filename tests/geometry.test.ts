import { describe, expect, it } from "vitest";
import { endLabelY, linePath, nearestIndex, xOf, yMax, yMin, yOf, type Box } from "../lib/chart/geometry";

const box: Box = { w: 248, top: 22, h: 150, max: 10 };
const M = 60_000;

describe("yOf and xOf", () => {
  it("puts the axis top at `top` and zero at the baseline", () => {
    expect(yOf(10, box)).toBe(22);
    expect(yOf(0, box)).toBe(172);
    expect(yOf(5, box)).toBe(97);
  });

  it("fits a non-zero minimum to the baseline", () => {
    const b: Box = { w: 100, top: 0, h: 100, min: 8, max: 9 };
    expect(yOf(8.5, b)).toBe(50);
    expect(yOf(9, b)).toBe(0);
    expect(yOf(8, b)).toBe(100);
  });

  it("spreads time from 0 to w", () => {
    expect(xOf(0, 0, 100, box)).toBe(0);
    expect(xOf(100, 0, 100, box)).toBe(248);
    expect(xOf(50, 0, 100, box)).toBe(124);
  });
});

describe("linePath", () => {
  it("draws one segment through close points", () => {
    const s = [0, 5, 10].map((m) => ({ t: m * M, v: 5 }));
    const d = linePath(s, box, 0, 10 * M, 30 * M);
    expect(d).toBe("M0 97 L124 97 L248 97");
  });

  it("starts a new segment across a gap longer than maxGapMs", () => {
    const s = [0, 5, 425, 430].map((m) => ({ t: m * M, v: 5 }));
    const d = linePath(s, box, 0, 430 * M, 30 * M);
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.startsWith("M0 97 L2.9 97 M245.1 97")).toBe(true);
  });

  it("returns an empty path for no points", () => {
    expect(linePath([], box, 0, 1, 1)).toBe("");
  });
});

describe("yMax", () => {
  it("rounds up to the next multiple of 5, leaving at least a quarter point of headroom", () => {
    expect(yMax([9.43])).toBe(10);
    expect(yMax([9.9])).toBe(15);
    expect(yMax([4])).toBe(5);
    expect(yMax([8.73, 6.5])).toBe(10);
    expect(yMax([])).toBe(5);
  });
});

describe("nearestIndex", () => {
  it("finds the closest point in time", () => {
    const s = [0, 10, 20].map((m) => ({ t: m * M, v: 1 }));
    expect(nearestIndex(s, 4 * M)).toBe(0);
    expect(nearestIndex(s, 16 * M)).toBe(2);
    expect(nearestIndex([], 0)).toBe(-1);
  });
});

describe("linePath with lone points", () => {
  it("draws a point with gaps on both sides as a dot (a zero-length stroke), not nothing", () => {
    const s = [
      { t: 0, v: 1 },
      { t: 60 * M, v: 2 },
      { t: 65 * M, v: 3 },
    ];
    const d = linePath(s, box, 0, 65 * M, 30 * M);
    expect(d.startsWith("M0 157 h0 M")).toBe(true);
    expect(d.match(/h0/g)).toHaveLength(1);
  });

  it("draws a single point as a dot", () => {
    expect(linePath([{ t: 0, v: 5 }], box, 0, 0, 30 * M)).toBe("M248 97 h0");
  });
});

describe("endLabelY", () => {
  it("leaves the label at the line's end when it's clear of the street dot", () => {
    expect(endLabelY(150, 60, 5, 250)).toBe(150);
  });

  it("moves the label off the street dot's label: 32 px below it, 38 px above (its word sits under its value)", () => {
    expect(endLabelY(70, 60, 5, 250)).toBe(92);
    expect(endLabelY(50, 60, 5, 250)).toBe(22);
  });

  it("flips to the dot's other side rather than leave the plot", () => {
    expect(endLabelY(20, 30, 5, 250)).toBe(62);
    expect(endLabelY(245, 240, 5, 250)).toBe(202);
  });

  it("keeps a label whose line ends below the plot at the bottom, near its line, not over the dot", () => {
    // Phone, axis 0–10: street 8.7% (dot at 41.5), cNGN ending at 0.5% (164.5), room down to 160.
    expect(endLabelY(164.5, 41.5, 5, 160)).toBe(160);
  });

  it("stays inside the plot even when neither side fits", () => {
    const y = endLabelY(40, 30, 5, 50);
    expect(y).toBeGreaterThanOrEqual(5);
    expect(y).toBeLessThanOrEqual(50);
  });
});

describe("yMin", () => {
  it("keeps 0 as the axis bottom when nothing is negative", () => {
    expect(yMin([])).toBe(0);
    expect(yMin([0, 2.4, 6.6])).toBe(0);
  });

  it("drops to the next multiple of 5 below a negative premium, with a quarter point to spare", () => {
    expect(yMin([-1.2, 3])).toBe(-5);
    expect(yMin([-4.9])).toBe(-10);
  });
});
