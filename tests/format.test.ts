import { describe, expect, it } from "vitest";
import { changeLabel, naira, pct, sinceLabel, usd, watParts } from "../lib/rates/format";

describe("watParts", () => {
  it("reads a UTC time as Lagos time", () => {
    const p = watParts(Date.UTC(2026, 11, 14, 7, 25));
    expect(p).toEqual({
      day: 14,
      weekday: "Monday",
      month: "December",
      year: 2026,
      time: "08:25",
      isoDate: "2026-12-14",
    });
  });

  it("rolls over to the next day after 23:00 UTC", () => {
    const p = watParts(Date.UTC(2026, 11, 14, 23, 30));
    expect(p.day).toBe(15);
    expect(p.weekday).toBe("Tuesday");
    expect(p.time).toBe("00:30");
    expect(p.isoDate).toBe("2026-12-15");
  });
});

describe("money and percent", () => {
  it("formats naira with grouping and two decimals", () => {
    expect(naira(1495.05)).toBe("₦1,495.05");
    expect(naira(8026.4, 0)).toBe("₦8,026");
  });

  it("formats dollars and percents", () => {
    expect(usd(66.888)).toBe("$66.89");
    expect(pct(8.7261)).toBe("8.73%");
  });
});

describe("sinceLabel", () => {
  const latest = Date.UTC(2026, 11, 14, 7, 25);

  it("says yesterday for the previous WAT day", () => {
    expect(sinceLabel(Date.UTC(2026, 11, 13, 21, 30), latest)).toBe("since 22:30 yesterday");
  });

  it("gives only the time on the same WAT day", () => {
    expect(sinceLabel(Date.UTC(2026, 11, 14, 5, 40), latest)).toBe("since 06:40");
  });

  it("names the day when it is further back", () => {
    expect(sinceLabel(Date.UTC(2026, 11, 12, 21, 30), latest)).toBe("since Sat 12 Dec, 22:30");
  });
});

describe("changeLabel", () => {
  it("says up, down or no change, in points", () => {
    expect(changeLabel(0.1949, "since 06:40")).toBe("Up 0.19 points since 06:40");
    expect(changeLabel(-1.2, "since 06:40")).toBe("Down 1.20 points since 06:40");
    expect(changeLabel(0.004, "since 06:40")).toBe("No change since 06:40");
  });
});
