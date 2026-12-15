import type { OnChainHistory } from "../rates/cngn";
import { pct, watParts } from "../rates/format";
import type { RatePoint } from "../rates/snapshots";
import { nearestIndex, yMax, yMin, type Series } from "./geometry";

export type Range = "48h" | "7d" | "90d";

/**
 * One range of the chart. Every range draws the same two lines on the same axis rule, with the same
 * labels; only the time span changes, and with it how often the on-chain line has a point.
 */
export type View = {
  /** Luno's street premium, collected every 5 minutes: the red line. */
  street: Series;
  /** cNGN's on-chain premium: the grey line. Hourly in the 48-hour and 7-day views, daily over 90 days. */
  onchain: Series;
  /** True when the on-chain line has one point a day. */
  daily: boolean;
  t0: number;
  t1: number;
  /** Axis bottom and top, in %: 0 (or a multiple of 5 below a negative value) to the next multiple of 5. */
  min: number;
  max: number;
  /** Each line lifts the pen across gaps longer than its own. */
  streetGapMs: number;
  onchainGapMs: number;
  band?: { from: number; to: number; label: string; detail: string };
  /** The on-chain line's last value, or "" when there's no on-chain line. */
  onchainLabel: string;
  dot: { t: number; v: number };
  dotLabel: string;
  ticks: { t: number; label: string }[];
};

/** What the chart reads out at one moment: each line's value there, or null when it has no point near it. */
export type Reading = { t: number; street: number | null; onchain: number | null };

const MIN = 60_000;
const H = 60 * MIN;
const DAY = 24 * H;

/** The cNGN jump the chart points at. Its percentages are read from the data, never typed in. */
const BAND = { from: "2026-11-09", to: "2026-11-17", label: "9–17 Nov" };

/** The street line breaks where the collector missed more than this. */
const STREET_GAP = 30 * MIN;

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

/** The collected street readings between t0 and t1, thinned to about one per `stepMs` when given. */
function streetLine(points: RatePoint[], t0: number, t1: number, stepMs: number | null): Series {
  const all = points.filter((p) => p.ts >= t0 && p.ts <= t1).map((p) => ({ t: p.ts, v: r2(p.premium) }));
  return stepMs ? thin(all, stepMs, STREET_GAP) : all;
}

/** What every range shares: the axis rule, the street dot and the end labels. */
function common(street: Series, onchain: Series, latest: RatePoint) {
  const values = [...street.map((p) => p.v), ...onchain.map((p) => p.v), latest.premium];
  const end = onchain.at(-1);
  return {
    min: yMin(values),
    max: yMax(values),
    streetGapMs: STREET_GAP,
    onchainLabel: end ? `${pct(end.v)} on-chain` : "",
    dot: { t: latest.ts, v: latest.premium },
    dotLabel: `${pct(latest.premium)} street`,
  };
}

/** The 48-hour and 7-day views: the street readings and cNGN's hourly points over the window. */
function shortView(history: OnChainHistory | null, points: RatePoint[], latest: RatePoint, span: number): View {
  const t1 = latest.ts;
  const from = t1 - span;
  const onchain = (history?.hourly ?? [])
    .filter((p) => p.t >= from && p.t <= t1)
    .map((p) => ({ t: p.t, v: r2(p.premium) }));
  // With no on-chain line to fill the window, start at the first collected point when history is shorter.
  const t0 = onchain.length > 0 ? from : Math.max(from, points[0]?.ts ?? from);
  const street = streetLine(points, t0, t1, span > 2 * DAY ? 15 * MIN : null);
  return {
    street,
    onchain,
    daily: false,
    t0,
    t1,
    onchainGapMs: 3 * H,
    ...common(street, onchain, latest),
    ticks: span <= 2 * DAY ? evenTicks(t0, t1, 3, weekdayTime) : evenTicks(t0, t1, 4, dayMonth),
  };
}

/** The 90-day view: cNGN one point a day (its median), and the street readings over the days collected. */
function longView(history: OnChainHistory | null, points: RatePoint[], latest: RatePoint): View {
  const days = history?.daily ?? [];
  const onchain = days.map((d) => ({ t: noonUtc(d.day), v: r2(d.premium) }));
  const t1 = Math.max(onchain.at(-1)?.t ?? latest.ts, latest.ts);
  const t0 = onchain[0]?.t ?? t1 - 90 * DAY;
  const street = streetLine(points, t0, t1, H);
  const from = days.find((d) => d.day === BAND.from);
  const to = days.find((d) => d.day === BAND.to);
  return {
    street,
    onchain,
    daily: true,
    t0,
    t1,
    onchainGapMs: 3 * DAY,
    band:
      from && to
        ? {
            from: noonUtc(from.day),
            to: noonUtc(to.day),
            label: BAND.label,
            detail: `${pct(from.premium)} to ${pct(to.premium)}`,
          }
        : undefined,
    ...common(street, onchain, latest),
    ticks: evenTicks(t0, t1, 4, dayMonth),
  };
}

/**
 * Everything the chart draws for each range, worked out on the server. The ranges share one axis, wide
 * enough for all of them, so switching range changes only the time span.
 */
export function buildViews(
  history: OnChainHistory | null,
  points: RatePoint[],
  latest: RatePoint,
): Record<Range, View> {
  const views = {
    "48h": shortView(history, points, latest, 2 * DAY),
    "7d": shortView(history, points, latest, 7 * DAY),
    "90d": longView(history, points, latest),
  };
  const all = Object.values(views);
  const min = Math.min(...all.map((v) => v.min));
  const max = Math.max(...all.map((v) => v.max));
  for (const v of all) Object.assign(v, { min, max });
  return views;
}

/** The moments a reader can stop at, by pointer or arrow key: every point of either line, in time order. */
export function stops(view: View): number[] {
  return [...view.street.map((p) => p.t), ...view.onchain.map((p) => p.t)].sort((a, b) => a - b);
}

/** A line's value at `t`, when it has a point within `within` ms of it. */
function valueNear(series: Series, t: number, within: number): number | null {
  const i = nearestIndex(series, t);
  return i >= 0 && Math.abs(series[i].t - t) <= within ? series[i].v : null;
}

/**
 * The readout at time `t`: snapped to the nearest point of either line, with each line's value there.
 * The street counts as there within the 30 minutes its line joins across; the on-chain line within half
 * its step (half an hour, or half a day over 90 days).
 */
export function readAt(view: View, t: number): Reading | null {
  const all = stops(view);
  if (all.length === 0) return null;
  const at = all[nearestIndex(all.map((s) => ({ t: s, v: 0 })), t)];
  return {
    t: at,
    street: valueNear(view.street, at, STREET_GAP),
    onchain: valueNear(view.onchain, at, (view.daily ? DAY : H) / 2),
  };
}
