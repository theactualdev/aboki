import { KEYS } from "../collector/store";

/** The slice of the Upstash client readPoints uses. */
export type PointsRedis = {
  get(key: string): Promise<unknown>;
  zrange(key: string, min: number, max: number | "+inf", opts: { byScore: true }): Promise<unknown[]>;
};

/**
 * The readings between `from` and `to` (ms, or "+inf"), for ratePoints: compact points, plus full
 * snapshots for the time before the deployed collector began writing points (aboki:points:since).
 * That covers the readings from before the switch without copying them across. Until the mark exists
 * every snapshot in the window is read; a bucket that has both a snapshot and a point is counted once.
 */
export async function readPoints(redis: PointsRedis, from: number, to: number | "+inf"): Promise<unknown[]> {
  const mark = Number(await redis.get(KEYS.pointsSince));
  const since = Number.isFinite(mark) && mark > 0 ? mark : null;
  const snapTo = since === null ? to : to === "+inf" ? since - 1 : Math.min(to, since - 1);
  const [snapshots, points] = await Promise.all([
    snapTo === "+inf" || snapTo >= from ? redis.zrange(KEYS.snapshots, from, snapTo, { byScore: true }) : [],
    redis.zrange(KEYS.points, from, to, { byScore: true }),
  ]);
  return [...snapshots, ...points];
}
