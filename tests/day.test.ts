import { describe, expect, it } from "vitest";
import type { Snapshot } from "../lib/collector/types";
import { addDays, hasDay, isDayIso, latestDay, pickDay, settled, shortDay, upcomingDay, watDayStart } from "../lib/rates/day";
import { pickRates } from "../lib/rates/pick";

/** A WAT wall-clock time as a timestamp (WAT is UTC+1). */
const wat = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo - 1, d, h - 1, mi);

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

const members = [
  snap(wat(2026, 12, 13, 23, 40), 1490),
  snap(wat(2026, 12, 14, 8, 25), 1495.05),
  snap(wat(2026, 12, 14, 23, 55), 1496.5),
  snap(wat(2026, 12, 15, 0, 5), 1497),
];

describe("isDayIso", () => {
  it("accepts a real calendar date", () => {
    expect(isDayIso("2026-12-14")).toBe(true);
  });

  it.each(["2026-02-30", "2026-12-1", "2026-12-14x", "../etc", ""])("rejects %j", (s) => {
    expect(isDayIso(s)).toBe(false);
  });
});

describe("day arithmetic", () => {
  it("moves across a year end and back a day", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-12-14", -1)).toBe("2026-12-13");
  });

  it("starts a WAT day at 23:00 UTC the evening before", () => {
    expect(watDayStart("2026-12-14")).toBe(Date.UTC(2026, 11, 13, 23));
  });

  it("names a day the way the day buttons do", () => {
    expect(shortDay("2026-12-13")).toBe("Sun 13 Dec");
    expect(shortDay("2026-12-15")).toBe("Tue 15 Dec");
  });
});

describe("pickDay", () => {
  it("takes a past day's last point and finds both neighbours", () => {
    const day = pickDay(members, "2026-12-14", wat(2026, 12, 15, 10, 0));
    expect(day?.rates.latest.street).toBe(1496.5);
    expect(day?.isToday).toBe(false);
    expect(day?.prev).toBe("2026-12-13");
    expect(day?.next).toBe("2026-12-15");
    expect(day?.rates.points.every((p) => p.ts <= wat(2026, 12, 14, 23, 55))).toBe(true);
    expect(day?.rates.compare?.street).toBe(1490);
  });

  it("marks today and gives it no next day", () => {
    const day = pickDay(members, "2026-12-15", wat(2026, 12, 15, 0, 10));
    expect(day?.isToday).toBe(true);
    expect(day?.next).toBeNull();
    expect(day?.prev).toBe("2026-12-14");
  });

  it("returns null for a day with no points", () => {
    expect(pickDay(members, "2026-12-12", wat(2026, 12, 15, 10, 0))).toBeNull();
  });
});

describe("hasDay", () => {
  it("says whether any point falls in a WAT day", () => {
    const points = pickDay(members, "2026-12-14", wat(2026, 12, 15, 10, 0))!.rates.points;
    expect(hasDay(points, "2026-12-13")).toBe(true);
    expect(hasDay(points, "2026-12-12")).toBe(false);
  });
});

describe("latestDay", () => {
  it("makes the home page's day from the latest rates", () => {
    const day = latestDay(pickRates(members)!, wat(2026, 12, 15, 9, 0));
    expect(day.iso).toBe("2026-12-15");
    expect(day.isToday).toBe(true);
    expect(day.prev).toBe("2026-12-14");
    expect(day.next).toBeNull();
  });
});

describe("settled", () => {
  const past = (now: number) => pickDay(members, "2026-12-14", now)!;

  it("keeps a past day for long only once the next day has rates and its last write has landed", () => {
    expect(settled(past(wat(2026, 12, 15, 12, 0)), wat(2026, 12, 15, 12, 0))).toBe(true);
  });

  it("doesn't settle a day in the first minutes after its midnight", () => {
    expect(settled(past(wat(2026, 12, 15, 0, 10)), wat(2026, 12, 15, 0, 10))).toBe(false);
  });

  it("doesn't settle a past day whose next day has no rates yet", () => {
    const last = pickDay(members, "2026-12-15", wat(2026, 12, 16, 9, 0))!;
    expect(last.next).toBeNull();
    expect(settled(last, wat(2026, 12, 16, 9, 0))).toBe(false);
  });

  it("never settles today", () => {
    const today = pickDay(members, "2026-12-15", wat(2026, 12, 15, 12, 0))!;
    expect(settled(today, wat(2026, 12, 15, 12, 0))).toBe(false);
  });
});

describe("upcomingDay", () => {
  it("names tomorrow while the latest rate is from today", () => {
    const day = latestDay(pickRates(members)!, wat(2026, 12, 15, 23, 0));
    expect(upcomingDay(day)).toEqual({ iso: "2026-12-16", begun: false });
  });

  it("knows the next day has begun after midnight, before its first rate", () => {
    const day = latestDay(pickRates(members)!, wat(2026, 12, 16, 0, 3));
    expect(day.today).toBe("2026-12-16");
    expect(upcomingDay(day)).toEqual({ iso: "2026-12-16", begun: true });
  });

  it("has nothing upcoming when the collector missed a whole day: that day will never get a page", () => {
    const day = latestDay(pickRates(members)!, wat(2026, 12, 17, 9, 0));
    expect(day.iso).toBe("2026-12-15");
    expect(upcomingDay(day)).toBeNull();
  });

  it("has nothing upcoming on a past day's page", () => {
    expect(upcomingDay(pickDay(members, "2026-12-14", wat(2026, 12, 15, 12, 0))!)).toBeNull();
  });
});
