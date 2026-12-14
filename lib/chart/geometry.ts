/** The plot area: x runs 0..w, y runs top..top+h; `max` (in %) sits at the top and `min` (default 0) at the baseline. */
export type Box = { w: number; top: number; h: number; max: number; min?: number };

/** Points in time order. `t` is ms; `v` is the premium in %. */
export type Series = { t: number; v: number }[];

const r1 = (n: number) => String(Math.round(n * 10) / 10);

export const yOf = (v: number, box: Box): number => {
  const min = box.min ?? 0;
  return box.top + box.h - ((v - min) / (box.max - min)) * box.h;
};

export const xOf = (t: number, t0: number, t1: number, box: Box): number =>
  t1 === t0 ? box.w : ((t - t0) / (t1 - t0)) * box.w;

/** An SVG path through the series that lifts the pen across gaps longer than `maxGapMs`. */
export function linePath(series: Series, box: Box, t0: number, t1: number, maxGapMs: number): string {
  return series
    .map((p, i) => {
      const cmd = i === 0 || p.t - series[i - 1].t > maxGapMs ? "M" : "L";
      return `${cmd}${r1(xOf(p.t, t0, t1, box))} ${r1(yOf(p.v, box))}`;
    })
    .join(" ");
}

/** The y-axis top: the next multiple of 5 that leaves at least a quarter point above the highest value. */
export function yMax(values: number[]): number {
  const top = values.length ? Math.max(...values) : 0;
  return Math.max(5, Math.ceil((top + 0.25) / 5) * 5);
}

/** A tight axis for small moves: half-point steps with at least a quarter point either side. */
export function fitRange(values: number[]): { min: number; max: number } {
  if (values.length === 0) return { min: 0, max: 5 };
  const min = Math.floor((Math.min(...values) - 0.25) / 0.5) * 0.5;
  const max = Math.ceil((Math.max(...values) + 0.25) / 0.5) * 0.5;
  return { min, max };
}

/** Index of the point closest in time to `t`, or −1 for an empty series. */
export function nearestIndex(series: Series, t: number): number {
  let best = -1;
  let dist = Infinity;
  series.forEach((p, i) => {
    const d = Math.abs(p.t - t);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}
