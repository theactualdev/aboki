import type { Rates } from "@/lib/rates/pick";
import { changeLabel, naira, pct, sinceLabel, watParts } from "@/lib/rates/format";

/** The day number, weekday and the time of the rate, as on a tear-off calendar sheet. */
export function DateBlock({ ts }: { ts: number }) {
  const d = watParts(ts);
  return (
    <section className="s-date">
      <h1 className="num daynum" aria-label={`${d.weekday} ${d.day} ${d.month} ${d.year}`}>
        {d.day}
      </h1>
      <div className="datetext">
        <span className="weekday">{d.weekday}</span>
        <span className="monthyear">
          {d.month} {d.year}
        </span>
        <span className="ui rateat">Rate at {d.time} WAT</span>
      </div>
    </section>
  );
}

/** The hand-drawn ring: the page's one highlight, kept for the premium. */
function Ring({ children }: { children: React.ReactNode }) {
  return (
    <span className="hand-ring">
      {children}
      <svg viewBox="0 0 112 36" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M8 20 C6 8 38 2 70 4 C98 6 110 13 106 23 C101 33 58 35 30 32 C11 30 2 23 9 13 C13 8 20 6 26 6"
          fill="none"
          style={{ stroke: "var(--today)" }}
          strokeWidth="2.4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

/** The rate and premium. A past day's page speaks in the past tense. */
export function Hero({ rates, isToday = true }: { rates: Rates; isToday?: boolean }) {
  const { latest, compare } = rates;
  const more = latest.premium >= 0;
  return (
    <section className="s-hero">
      <p className="lead">{isToday ? "Today a dollar costs" : "That day a dollar cost"}</p>
      <div className="num rate">{naira(latest.street)}</div>
      <p className="ringline">
        on the street (Luno). {isToday ? "That’s" : "That was"}{" "}
        <Ring>
          {pct(Math.abs(latest.premium))} {more ? "more" : "less"}
        </Ring>{" "}
        than the official {naira(latest.official)}.
      </p>
      {compare && (
        <p className="ui change">
          {changeLabel(latest.premium - compare.premium, sinceLabel(compare.ts, latest.ts))}
        </p>
      )}
    </section>
  );
}
