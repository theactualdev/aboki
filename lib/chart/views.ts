import type { DayPoint } from "../rates/cngn";
import { pct, watParts } from "../rates/format";
import type { RatePoint } from "../rates/snapshots";
import { fitRange, yMax, type Series } from "./geometry";

export type Range = "48h" | "7d" | "90d";

export type View = {
  /** "cngn": the on-chain daily line with the street dot. "street": the collected Luno line. */
  kind: "cngn" | "street";
  series: Series;
  t0: number;
  t1: number;
  /** Axis bottom and top, in %. The on-chain view starts at 0; street views fit their data. */
  min: number;
  max: number;
  /** Lift the pen across gaps longer than this. */
  maxGapMs: number;
  band?: { from: number; to: number; label: string; detail: string };
  endLabel: string;
  dot: { t: number; v: number };
  dotLabel: string;
  ticks: { t: number; label: string }[];
};

const H = 3_600_000;
const DAY = 24 * H;

/** The cNGN jump the chart points at. Its percentages are read from the data, never typed in. */
const BAND = { from: "2026-11-09", to: "2026-11-17", label: "9–17 Nov" };

const noonUtc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), 12);

const dayMonth = (t: number) => {
  const p = watParts(t);
  return `${p.day} ${p.month.slice(0, 3)}`;
};

const weekdayTime = (t: number) => {
  const p = watParts(t);
  return `${p.weekday.slice(0, 3)} ${p.time}`;
};

function evenTicks(t0: number, t1: number, n: number, label: (t: number) => string) {
  return Array.from({ length: n }, (_, i) => {
    const t = t0 + ((t1 - t0) * i) / (n - 1);
    return { t, label: label(t) };
  });
}

function streetView(points: RatePoint[], latest: RatePoint, span: number): View {
  const t1 = latest.ts;
  // Start at the first collected point when history is shorter than the window.
  const t0 = Math.max(t1 - span, points[0]?.ts ?? t1 - span);
  const series = points.filter((p) => p.ts >= t0 && p.ts <= t1).map((p) => ({ t: p.ts, v: p.premium }));
  const label = `${pct(latest.premium)} street`;
  const { min, max } = fitRange([...series.map((p) => p.v), latest.premium]);
  return {
    kind: "street",
    series,
    t0,
    t1,
    min,
    max,
    maxGapMs: 30 * 60_000,
    endLabel: label,
    dot: { t: latest.ts, v: latest.premium },
    dotLabel: label,
    ticks: span <= 2 * DAY ? evenTicks(t0, t1, 3, weekdayTime) : evenTicks(t0, t1, 4, dayMonth),
  };
}

function cngnView(cngn: DayPoint[] | null, latest: RatePoint): View {
  const days = cngn ?? [];
  const series = days.map((d) => ({ t: noonUtc(d.day), v: d.premium }));
  const dot = { t: latest.ts, v: latest.premium };
  const t1 = Math.max(series.at(-1)?.t ?? dot.t, dot.t);
  const t0 = series[0]?.t ?? t1 - 90 * DAY;
  const from = days.find((d) => d.day === BAND.from);
  const to = days.find((d) => d.day === BAND.to);
  const last = series.at(-1);
  return {
    kind: "cngn",
    series,
    t0,
    t1,
    min: 0,
    max: yMax([...series.map((p) => p.v), dot.v]),
    maxGapMs: 3 * DAY,
    band:
      from && to
        ? {
            from: noonUtc(from.day),
            to: noonUtc(to.day),
            label: BAND.label,
            detail: `${pct(from.premium)} to ${pct(to.premium)}`,
          }
        : undefined,
    endLabel: last ? `${pct(last.v)} on-chain` : "",
    dot,
    dotLabel: `${pct(dot.v)} street`,
    ticks: evenTicks(t0, t1, 4, dayMonth),
  };
}

/** Everything the chart draws for each range, worked out on the server. */
export function buildViews(cngn: DayPoint[] | null, points: RatePoint[], latest: RatePoint): Record<Range, View> {
  return {
    "48h": streetView(points, latest, 2 * DAY),
    "7d": streetView(points, latest, 7 * DAY),
    "90d": cngnView(cngn, latest),
  };
}
