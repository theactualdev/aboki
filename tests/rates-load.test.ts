import { describe, expect, it } from "vitest";
import { pickRates } from "../lib/rates/pick";
import type { Snapshot } from "../lib/collector/types";

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 14, 7, 25);

const snap = (ts: number, street: number): Snapshot => ({
  v: 1,
  ts,
  bucket: ts,
  source: "vercel",
  venues: [
    {
      exchange: "Luno",
      base: "USDT",
      target: "NGN",
      last: street,
      volumeBase: 1,
      volumeUsd: 1,
      convertedLastUsd: null,
      spreadPct: null,
      lastTradedAt: null,
      isStale: false,
      isAnomaly: false,
    },
  ],
  luno: [],
  official: { usdtNgn: 1375.06, usdcNgn: 1375.06, usdtUsd: 1, usdcUsd: 1, updatedAt: 0 },
  cngn: null,
  errors: [],
});

describe("pickRates", () => {
  it("returns null when nothing has been collected", () => {
    expect(pickRates([])).toBeNull();
  });

  it("returns null when no snapshot is complete", () => {
    expect(pickRates([{ ...snap(T0, 1495.05), official: null }])).toBeNull();
  });

  it("returns every point, the latest, and the one to compare it with", () => {
    const r = pickRates([snap(T0 - 24 * H, 1492), snap(T0 - 2 * H, 1494), snap(T0, 1495.05)]);
    expect(r?.points).toHaveLength(3);
    expect(r?.latest.street).toBe(1495.05);
    expect(r?.compare?.street).toBe(1492);
  });
});
