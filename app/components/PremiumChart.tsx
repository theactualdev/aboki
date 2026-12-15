"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { endLabelY, linePath, nearestIndex, xOf, yOf, type Box } from "@/lib/chart/geometry";
import { readAt, stops, type Range, type Reading, type View } from "@/lib/chart/views";
import { pct, watParts } from "@/lib/rates/format";

const RANGES: { id: Range; label: string; title: string }[] = [
  { id: "48h", label: "48 hours", title: "48 hours" },
  { id: "7d", label: "7 days", title: "7 days" },
  { id: "90d", label: "90 days", title: "90 days" },
];

const INK = "#141418";
const MUTED = "#565863";
const TRACE = "#8B8D98";
const TODAY = "#C8102E";

function layout(width: number) {
  const wide = width >= 500;
  const labelSpace = wide ? 86 : 70;
  return {
    wide,
    height: wide ? 300 : 206,
    box: { w: Math.max(120, width - labelSpace), top: wide ? 26 : 22, h: wide ? 230 : 150, max: 10 } as Box,
    small: wide ? 13 : 12,
    big: wide ? 15 : 13,
    dotR: wide ? 7 : 6,
  };
}

/** The readout's text: when, then each line's value there. */
function readout(view: View, r: Reading) {
  const p = watParts(r.t);
  const when = view.daily ? `${p.day} ${p.month.slice(0, 3)}` : `${p.weekday.slice(0, 3)} ${p.day} ${p.month.slice(0, 3)}, ${p.time}`;
  const values = [
    r.street !== null ? `${pct(r.street)} street` : null,
    r.onchain !== null ? `${pct(r.onchain)} on-chain` : null,
  ];
  return { when, value: values.filter(Boolean).join(", ") };
}

/** What a screen reader hears for the chart. A past day's page speaks in the past tense. */
function summary(view: View, isToday: boolean) {
  if (view.street.length === 0 && view.onchain.length === 0) return "No points in this range yet.";
  const from = view.ticks[0]?.label;
  const to = view.ticks.at(-1)?.label;
  const said = [
    `Premiums over the official rate from ${from} to ${to}.`,
    `Luno’s street premium ${isToday ? "today is" : "that day was"} ${pct(view.dot.v)}.`,
  ];
  const first = view.onchain[0];
  const last = view.onchain.at(-1);
  if (first && last) {
    const high = Math.max(...view.onchain.map((p) => p.v));
    said.push(`On-chain cNGN: ${pct(first.v)} at the start, ${pct(last.v)} at the end, ${pct(high)} at its highest.`);
  }
  return said.join(" ");
}

/** The caption under the chart: the same two lines explained in every range. */
function caption(view: View, collectedSince: string) {
  const street = `The red line is Luno’s street rate, collected every 5 minutes ${collectedSince}.`;
  if (view.onchain.length === 0) {
    return `${street} It’s the premium over the official rate; breaks in the line are times the collector missed.`;
  }
  return `${street} The grey line is the on-chain naira rate (cNGN on Solana), one point ${view.daily ? "a day" : "an hour"}. Both are premiums over the official rate. Hover or tap the chart to read them.`;
}

export function PremiumChart({
  views,
  initial,
  collectedSince,
  isToday = true,
}: {
  views: Record<Range, View>;
  initial: Range;
  collectedSince: string;
  isToday?: boolean;
}) {
  const [range, setRange] = useState<Range>(initial);
  // null until the browser measures the box: the server draws at phone size and CSS scales it (see .unmeasured).
  const [width, setWidth] = useState<number | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = views[range];
  // Every point of either line is a stop for the pointer and the arrow keys.
  const all = useMemo(() => stops(view).map((t) => ({ t, v: 0 })), [view]);
  const drawWidth = width ?? 318;
  const L = layout(drawWidth);
  const box: Box = { ...L.box, min: view.min, max: view.max };
  const x = (t: number) => xOf(t, view.t0, view.t1, box);
  const y = (v: number) => yOf(v, box);
  const base = y(view.min);
  const half = (view.min + view.max) / 2;
  const axis = (v: number) => `${+v.toFixed(2)}%`;
  const lx = box.w + 10;

  const dotY = y(view.dot.v);
  const [dotValue, dotWord] = view.dotLabel.split(" ");
  const last = view.onchain.at(-1);
  // The on-chain end label (value at +10, word below it) stays clear of the street dot's label and of the
  // SVG's top edge and the date ticks.
  const endY = last ? endLabelY(y(last.v), dotY, L.big - 8, L.height - L.small - (L.wide ? 26 : 24) - 10) : dotY;
  const [endValue, endWord] = view.onchainLabel.split(" ");

  const reading = active !== null && all[active] ? readAt(view, all[active].t) : null;
  const tip = reading ? readout(view, reading) : null;

  function pick(e: PointerEvent<SVGSVGElement>) {
    if (all.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const t = view.t0 + (Math.min(Math.max(px, 0), box.w) / box.w) * (view.t1 - view.t0);
    setActive(nearestIndex(all, t));
  }

  function keys(e: KeyboardEvent<SVGSVGElement>) {
    const n = all.length;
    if (n === 0) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const step = e.key === "ArrowLeft" ? -1 : 1;
      setActive((i) => (i === null ? n - 1 : Math.min(n - 1, Math.max(0, i + step))));
    } else if (e.key === "Escape") {
      setActive(null);
    }
  }

  const title = RANGES.find((r) => r.id === range)!.title;

  return (
    <>
      <div className="chart-head">
        <h2>The premium over {title}</h2>
        <div className="seg" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => {
                setRange(r.id);
                setActive(null);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className={width === null ? "chart-box unmeasured" : "chart-box"} ref={boxRef}>
        {view.daily && view.onchain.length === 0 ? (
          <p className="caption chart-fallback">
            CoinGecko’s cNGN history didn’t load just now, so there’s no 90-day line. The 48-hour and 7-day views
            still show the street rate we collect.
          </p>
        ) : (
          <svg
            width={width ?? undefined}
            height={width === null ? undefined : L.height}
            viewBox={`0 0 ${drawWidth} ${L.height}`}
            preserveAspectRatio="xMinYMin meet"
            role="img"
            aria-label={summary(view, isToday)}
            tabIndex={0}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
            onKeyDown={keys}
            onBlur={() => setActive(null)}
          >
            <line x1={0} x2={box.w} y1={y(view.max)} y2={y(view.max)} stroke="#ECEDF1" />
            <line x1={0} x2={box.w} y1={y(half)} y2={y(half)} stroke="#ECEDF1" />
            {view.band && (
              <>
                <rect
                  x={x(view.band.from)}
                  y={y(view.max)}
                  width={Math.max(2, x(view.band.to) - x(view.band.from))}
                  height={base - y(view.max)}
                  fill="#EEEFF3"
                />
                <text
                  x={x(view.band.from) - 6}
                  y={L.wide ? 48 : 42}
                  textAnchor="end"
                  fontSize={L.small + (L.wide ? 1 : 0)}
                  fontWeight={700}
                  fill={INK}
                >
                  {view.band.label}
                </text>
                <text
                  x={x(view.band.from) - 6}
                  y={L.wide ? 66 : 57}
                  textAnchor="end"
                  fontSize={L.small + (L.wide ? 1 : 0)}
                  fill={MUTED}
                >
                  {view.band.detail}
                </text>
              </>
            )}
            <line x1={0} x2={box.w} y1={base} y2={base} stroke="#B9BBC4" />

            {view.onchain.length > 0 && (
              <path
                d={linePath(view.onchain, box, view.t0, view.t1, view.onchainGapMs)}
                fill="none"
                stroke={TRACE}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {view.street.length > 0 && (
              <path
                d={linePath(view.street, box, view.t0, view.t1, view.streetGapMs)}
                fill="none"
                stroke={TODAY}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Axis labels sit over the lines, outlined in white, so a line passing behind one can't hide it. */}
            <g fontSize={L.small} fill={MUTED} stroke="#FFFFFF" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
              <text x={0} y={y(view.max) - 6}>{axis(view.max)}</text>
              <text x={0} y={y(half) - 6}>{axis(half)}</text>
              {view.min !== 0 && (
                <text x={0} y={base - 6}>
                  {axis(view.min)}
                </text>
              )}
            </g>

            {reading && (
              <>
                <line x1={x(reading.t)} x2={x(reading.t)} y1={y(view.max)} y2={base} stroke={INK} strokeWidth={1} />
                {reading.onchain !== null && (
                  <circle cx={x(reading.t)} cy={y(reading.onchain)} r={5} fill={INK} stroke="#FFFFFF" strokeWidth={2} />
                )}
                {reading.street !== null && (
                  <circle cx={x(reading.t)} cy={y(reading.street)} r={5} fill={INK} stroke="#FFFFFF" strokeWidth={2} />
                )}
              </>
            )}

            <circle cx={x(view.dot.t)} cy={dotY} r={L.dotR} fill={TODAY} stroke="#FFFFFF" strokeWidth={2} />
            <text x={lx} y={dotY + 4} fontSize={L.big} fontWeight={700} fill={INK}>
              {dotValue}
            </text>
            <text x={lx} y={dotY + (L.wide ? 20 : 18)} fontSize={L.small} fill={MUTED}>
              {dotWord}
            </text>
            {last && (
              <>
                <text x={lx} y={endY + 10} fontSize={L.big} fontWeight={700} fill={INK}>
                  {endValue}
                </text>
                <text x={lx} y={endY + (L.wide ? 26 : 24)} fontSize={L.small} fill={MUTED}>
                  {endWord}
                </text>
              </>
            )}

            {view.ticks.map((t, i) => (
              <text
                key={t.t}
                x={i === 0 ? 0 : i === view.ticks.length - 1 ? box.w : x(t.t)}
                y={L.height - 6}
                textAnchor={i === 0 ? "start" : i === view.ticks.length - 1 ? "end" : "middle"}
                fontSize={L.small}
                fill={MUTED}
              >
                {t.label}
              </text>
            ))}
          </svg>
        )}
        {reading && tip && (
          <div
            className="tip"
            style={{ left: Math.min(Math.max(x(reading.t), 70), drawWidth - 70) }}
            aria-live="polite"
          >
            {tip.when}: <b>{tip.value}</b>
          </div>
        )}
      </div>

      {/* With no on-chain history the 90-day box already says so; a caption under it would contradict it. */}
      {!(view.daily && view.onchain.length === 0) && <p className="caption">{caption(view, collectedSince)}</p>}
    </>
  );
}
