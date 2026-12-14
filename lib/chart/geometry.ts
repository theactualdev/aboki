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

/**
 * An SVG path through the series that lifts the pen across gaps longer than `maxGapMs`. A point with
 * a gap on both sides gets a zero-length stroke, which round caps draw as a dot.
 */
export function linePath(series: Series, box: Box, t0: number, t1: number, maxGapMs: number): string {
  const breaks = (i: number) => i === 0 || i === series.length || series[i].t - series[i - 1].t > maxGapMs;
  return series
    .map((p, i) => {
      const at = `${r1(xOf(p.t, t0, t1, box))} ${r1(yOf(p.v, box))}`;
      if (!breaks(i)) return `L${at}`;
      return breaks(i + 1) ? `M${at} h0` : `M${at}`;
    })
    .join(" ");
}

/**
 * Where the on-chain end label goes: level with its line's end, kept inside [lo, hi], and moved off the
 * street dot's label when it comes too close: `below` px under the dot, or `above` px over it (more,
 * because the label's word sits 16 px under its value and would touch the dot's value). It takes the
 * side its line is on, the other side when that one leaves the plot, and stays inside the plot either way.
 */
export function endLabelY(lineY: number, dotY: number, lo: number, hi: number, below = 32, above = 38): number {
  const fit = (v: number) => Math.min(Math.max(v, lo), hi);
  const y = fit(lineY);
  const under = dotY + below;
  const over = dotY - above;
  if (y >= under || y <= over) return y;
  const [first, second] = y >= dotY ? [under, over] : [over, under];
  if (first >= lo && first <= hi) return first;
  if (second >= lo && second <= hi) return second;
  return fit(first);
}

/** The y-axis top: the next multiple of 5 that leaves at least a quarter point above the highest value. */
export function yMax(values: number[]): number {
  const top = values.length ? Math.max(...values) : 0;
  return Math.max(5, Math.ceil((top + 0.25) / 5) * 5);
}

/** The y-axis bottom: 0, or the next multiple of 5 below a negative value with a quarter point to spare. */
export function yMin(values: number[]): number {
  const low = values.length ? Math.min(...values) : 0;
  return low >= 0 ? 0 : -Math.ceil((-low + 0.25) / 5) * 5;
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
