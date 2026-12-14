import { describe, expect, it } from "vitest";
import { linePath, nearestIndex, xOf, yMax, yOf, type Box } from "../lib/chart/geometry";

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
