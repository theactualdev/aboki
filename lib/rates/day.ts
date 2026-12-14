import { watParts } from "./format";
import type { Rates } from "./pick";
import { compareWith, ratePoints, type RatePoint } from "./snapshots";

/** The first WAT day with collected rates (collection began 13 Dec, 23:33 WAT). */
export const FIRST_DAY = "2026-12-13";

const H = 3_600_000;
const DAY = 24 * H;

/** One WAT day's page: its last rate and the 7 days before it, and its neighbours when they have data. */
export type Day = { iso: string; isToday: boolean; rates: Rates; prev: string | null; next: string | null };

const utcMidnight = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

/** `YYYY-MM-DD` naming a real calendar date. */
export function isDayIso(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return new Date(utcMidnight(s)).toISOString().slice(0, 10) === s;
}

export function addDays(iso: string, n: number): string {
  return new Date(utcMidnight(iso) + n * DAY).toISOString().slice(0, 10);
}

/** When a WAT day begins. WAT is UTC+1 all year. */
export function watDayStart(iso: string): number {
  return utcMidnight(iso) - H;
}

/** "Sun 13 Dec". */
export function shortDay(iso: string): string {
  const p = watParts(watDayStart(iso) + 12 * H);
  return `${p.weekday.slice(0, 3)} ${p.day} ${p.month.slice(0, 3)}`;
}

const inDay = (ts: number, iso: string) => {
  const start = watDayStart(iso);
  return ts >= start && ts < start + DAY;
};

export function hasDay(points: RatePoint[], iso: string): boolean {
  return points.some((p) => inDay(p.ts, iso));
}

/** Snapshot members → the page for one WAT day, or null when that day has no usable point. */
export function pickDay(members: unknown[], iso: string, now: number): Day | null {
  const all = ratePoints(members);
  const latest = all.filter((p) => inDay(p.ts, iso)).at(-1);
  if (!latest) return null;
  const points = all.filter((p) => p.ts <= latest.ts);
  const prev = addDays(iso, -1);
  const next = addDays(iso, 1);
  return {
    iso,
    isToday: iso === watParts(now).isoDate,
    rates: { points, latest, compare: compareWith(points, latest) },
    prev: hasDay(all, prev) ? prev : null,
    next: hasDay(all, next) ? next : null,
  };
}

/** The home page's day: the day of the latest rate, treated as today. */
export function latestDay(rates: Rates): Day {
  const iso = watParts(rates.latest.ts).isoDate;
  const prev = addDays(iso, -1);
  return { iso, isToday: true, rates, prev: hasDay(rates.points, prev) ? prev : null, next: null };
}
