import type { DayPoint } from "../rates/cngn";
import { pct, watParts } from "../rates/format";
import type { RatePoint } from "../rates/snapshots";
import { fitRange, yMax, yMin, type Series } from "./geometry";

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

/** The street line breaks where the collector missed more than this. */
const STREET_GAP = 30 * 60_000;

/** Premiums go into the page as data, so they carry 2 decimals, as the labels do. */
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * About one point per `stepMs` slot (a week of 5-minute readings is more points than the chart has pixels).
 * A point is dropped only when the next one shares its slot and still joins the last point kept within
 * `maxGapMs`, so the line breaks exactly where the readings do.
 */
function thin(series: Series, stepMs: number, maxGapMs: number): Series {
  const slot = (t: number) => Math.floor(t / stepMs);
  const out: Series = [];
  series.forEach((p, i) => {
    const next = series[i + 1];
    const kept = out.at(-1);
    const drop = next && kept && slot(next.t) === slot(p.t) && next.t - kept.t <= maxGapMs;
    if (!drop) out.push(p);
  });
  return out;
}

function streetView(points: RatePoint[], latest: RatePoint, span: number): View {
  const t1 = latest.ts;
  // Start at the first collected point when history is shorter than the window.
  const t0 = Math.max(t1 - span, points[0]?.ts ?? t1 - span);
  const all = points.filter((p) => p.ts >= t0 && p.ts <= t1).map((p) => ({ t: p.ts, v: r2(p.premium) }));
  const series = span > 2 * DAY ? thin(all, 15 * 60_000, STREET_GAP) : all;
  const label = `${pct(latest.premium)} street`;
  const { min, max } = fitRange([...series.map((p) => p.v), latest.premium]);
  return {
    kind: "street",
    series,
    t0,
    t1,
    min,
    max,
    maxGapMs: STREET_GAP,
    endLabel: label,
    dot: { t: latest.ts, v: latest.premium },
    dotLabel: label,
    ticks: span <= 2 * DAY ? evenTicks(t0, t1, 3, weekdayTime) : evenTicks(t0, t1, 4, dayMonth),
  };
}

function cngnView(cngn: DayPoint[] | null, latest: RatePoint): View {
  const days = cngn ?? [];
  const series = days.map((d) => ({ t: noonUtc(d.day), v: r2(d.premium) }));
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
    min: yMin([...series.map((p) => p.v), dot.v]),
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
