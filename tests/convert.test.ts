import { describe, expect, it } from "vitest";
import { convert, parseAmount } from "../lib/rates/convert";

describe("convert", () => {
  it("turns naira into dollars at both rates and prices the gap in naira", () => {
    const r = convert(100_000, "ngn", 1495.05, 1375.06);
    expect(r.atStreet.toFixed(2)).toBe("66.89");
    expect(r.atOfficial.toFixed(2)).toBe("72.72");
    expect(Math.round(r.gap)).toBe(8026);
  });

  it("turns dollars into naira at both rates and prices the gap in naira", () => {
    const r = convert(100, "usd", 1495.05, 1375.06);
    expect(r.atStreet).toBeCloseTo(149_505, 6);
    expect(r.atOfficial).toBeCloseTo(137_506, 6);
    expect(Math.round(r.gap)).toBe(11_999);
  });
});

describe("parseAmount", () => {
  it("accepts grouping commas, spaces and a decimal point", () => {
    expect(parseAmount("100,000")).toBe(100_000);
    expect(parseAmount(" 2 500.50 ")).toBe(2500.5);
  });

  it("returns null for empty, negative or non-numeric input", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1.2.3")).toBeNull();
  });
});
