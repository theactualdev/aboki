import type { Day } from "../rates/day";
import { naira, pct, watParts } from "../rates/format";
import { SITE } from "../site";

/** The strip under the rate on Pick-card: 1056 wide, with 14 px kept clear at each end for the dots. */
const WIDTH = 1056;
const INSET = 14;

export type CardScale = { offX: number; strX: number; mid: number; bracket: string };

// Pick-card's window: ₦1,350 to ₦1,510 when the official rate was ₦1,375.06. Kept in proportion to
// the official rate, so a bigger premium draws a longer bracket and cards compare from day to day.
const LO = 1350 / 1375.06;
const HI = 1510 / 1375.06;
// Room kept beyond a street rate that falls outside the window: ₦5, about 32 px past the dot.
const PAD = 5 / 1375.06;

/**
 * The gap label's box on the strip: as wide as the label, centred on the bracket, and moved only as far
 * as it must to stay on the strip. The renderer can't measure text, so the width comes from the label's
 * length at Anybody 700, 26 px (about 0.54 em a character, measured; 0.56 keeps it on the safe side).
 */
export function labelBox(mid: number, text: string): { left: number; width: number } {
  const width = Math.ceil(text.length * 26 * 0.56);
  return { left: Math.min(Math.max(mid - width / 2, 0), WIDTH - width), width };
}

/** The official and street rates on one to-scale strip, widened only when the street rate falls outside it. */
export function cardScale(official: number, street: number): CardScale {
  const lo = Math.min(official * LO, street - official * PAD);
  const hi = Math.max(official * HI, street + official * PAD);
  const x = (v: number) => INSET + ((v - lo) / (hi - lo)) * (WIDTH - 2 * INSET);
  const offX = x(official);
  const strX = x(street);
  return {
    offX,
    strX,
    mid: (offX + strX) / 2,
    bracket: `M${offX.toFixed(1)} 56 V36 H${strX.toFixed(1)} V56`,
  };
}

export type CardModel = {
  dateLine: string;
  rate: string;
  ring: string;
  rest: string;
  gap: string;
  url: string;
  scale: CardScale;
};

/** Every line of a day's share card. */
export function cardModel(day: Day): CardModel {
  const { street, official, premium, ts } = day.rates.latest;
  const p = watParts(ts);
  return {
    dateLine: `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.time} WAT`,
    rate: naira(street),
    ring: `${pct(Math.abs(premium))} ${premium >= 0 ? "above" : "below"}`,
    rest: `the official ${naira(official)}`,
    gap: `${naira(Math.abs(street - official))} gap per dollar`,
    url: `${SITE}/d/${day.iso}`,
    scale: cardScale(official, street),
  };
}
