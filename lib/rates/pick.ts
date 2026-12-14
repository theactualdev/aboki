import { compareWith, ratePoints, type RatePoint } from "./snapshots";

export type Rates = { points: RatePoint[]; latest: RatePoint; compare: RatePoint | null };

/** Snapshot members from Redis → every usable point, the latest one, and the point to compare it with. */
export function pickRates(members: unknown[]): Rates | null {
  const points = ratePoints(members);
  const latest = points.at(-1);
  if (!latest) return null;
  return { points, latest, compare: compareWith(points, latest) };
}
