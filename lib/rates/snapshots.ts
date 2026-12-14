import type { Snapshot } from "../collector/types";

/** One moment's rates. `premium` is a percent: 8.73 means the street pays 8.73% more. */
export type RatePoint = { ts: number; street: number; official: number; premium: number };

const H = 3_600_000;

/** Street rate (Luno USDT/NGN via CoinGecko, else Luno's own last trade) against the official rate. */
export function toRatePoint(s: Snapshot): RatePoint | null {
  const street =
    s.venues?.find((v) => v.base === "USDT")?.last ?? s.luno?.find((t) => t.pair === "USDTNGN")?.lastTrade;
  const official = s.official?.usdtNgn;
  if (!street || !official || street <= 0 || official <= 0) return null;
  return { ts: s.ts, street, official, premium: (street / official - 1) * 100 };
}

function asSnapshot(m: unknown): Snapshot | null {
  let v = m;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object") return null;
  const s = v as Partial<Snapshot>;
  if (s.v !== 1 || typeof s.ts !== "number" || typeof s.bucket !== "number") return null;
  return s as Snapshot;
}

type Reading = { bucket: number; vercel: boolean; point: RatePoint | null };

/** A snapshot, or a compact point from aboki:points (`{ p: 1, ts, bucket, source, street, official }`). */
function asReading(m: unknown): Reading | null {
  let v = m;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  const c = v as { p?: unknown; ts?: unknown; bucket?: unknown; source?: unknown; street?: unknown; official?: unknown } | null;
  if (c && typeof c === "object" && c.p === 1) {
    const { ts, bucket, street, official } = c;
    if (typeof ts !== "number" || typeof bucket !== "number" || typeof street !== "number" || typeof official !== "number") return null;
    if (street <= 0 || official <= 0) return null;
    return { bucket, vercel: c.source === "vercel", point: { ts, street, official, premium: (street / official - 1) * 100 } };
  }
  const s = asSnapshot(v);
  return s ? { bucket: s.bucket, vercel: s.source === "vercel", point: toRatePoint(s) } : null;
}

/** Redis members → one rate point per 5-minute bucket (complete first, then the vercel source), by time. */
export function ratePoints(members: unknown[]): RatePoint[] {
  const best = new Map<number, { point: RatePoint | null; vercel: boolean }>();
  for (const m of members) {
    const r = asReading(m);
    if (!r) continue;
    const { bucket, point, vercel } = r;
    const prev = best.get(bucket);
    const better =
      !prev || (point && !prev.point) || (!!point === !!prev.point && vercel && !prev.vercel);
    if (better) best.set(bucket, { point, vercel });
  }
  return [...best.values()]
    .flatMap((b) => (b.point ? [b.point] : []))
    .sort((a, b) => a.ts - b.ts);
}

/**
 * The point to compare today's rate with: the one nearest 24 hours earlier.
 * When nothing is at least 12 hours older, the oldest point. Null when there is nothing else.
 */
export function compareWith(points: RatePoint[], latest: RatePoint): RatePoint | null {
  const older = points.filter((p) => p.ts < latest.ts);
  if (older.length === 0) return null;
  const target = latest.ts - 24 * H;
  const candidates = older.filter((p) => p.ts <= latest.ts - 12 * H);
  if (candidates.length === 0) return older[0];
  return candidates.reduce((a, b) => (Math.abs(b.ts - target) < Math.abs(a.ts - target) ? b : a));
}
