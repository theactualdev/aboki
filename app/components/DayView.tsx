import Link from "next/link";
import { buildViews } from "@/lib/chart/views";
import type { OnChainHistory } from "@/lib/rates/cngn";
import { shortDay, upcomingDay, type Day } from "@/lib/rates/day";
import { naira, pct, watParts } from "@/lib/rates/format";
import type { Solana } from "@/lib/rates/solana";
import { Converter } from "./Converter";
import { DayNav } from "./DayNav";
import { DateBlock, Hero } from "./Hero";
import { OnSolana } from "./OnSolana";
import { PremiumChart } from "./PremiumChart";
import { ShareToday } from "./ShareToday";
import { Footer, Sheet } from "./Sheet";
import { UpdatedAgo } from "./UpdatedAgo";

function shareText(day: Day): string {
  const { street, official, premium } = day.rates.latest;
  const side = `${pct(Math.abs(premium))} ${premium >= 0 ? "above" : "below"} the official ${naira(official)}`;
  return day.isToday
    ? `A dollar costs ${naira(street)} on the street today (Luno), ${side}.`
    : `On ${shortDay(day.iso)} a dollar cost ${naira(street)} on the street (Luno), ${side}.`;
}

/** One day's sheet: the home page for today, and each /d/<date> page. */
export function DayView({ day, cngn, solana }: { day: Day; cngn: OnChainHistory | null; solana: Solana | null }) {
  const { latest, points } = day.rates;
  const first = watParts(points[0].ts);
  // The on-chain line stops at the page's day, so a past page shows no later days (buildViews cuts the hourly
  // points at the page's last reading).
  const daily = cngn?.daily.filter((d) => d.day <= day.iso) ?? [];
  const views = buildViews(cngn && daily.length > 0 ? { daily, hourly: cngn.hourly } : null, points, latest);

  return (
    <main className="page">
      <header className="top">
        <div className="ui brand">Aboki rate</div>
        <div className="ui updated">
          {day.isToday ? (
            <UpdatedAgo ts={latest.ts} time={watParts(latest.ts).time} />
          ) : (
            <Link href="/">Today’s rate</Link>
          )}
        </div>
      </header>

      <Sheet>
        <DateBlock ts={latest.ts} />
        <Hero rates={day.rates} isToday={day.isToday} />
        <section className="s-chart">
          <PremiumChart
            views={views}
            initial={daily.length > 0 ? "90d" : "48h"}
            collectedSince={`since ${first.day} ${first.month}`}
            isToday={day.isToday}
          />
        </section>
        <section className="s-convert">
          <Converter street={latest.street} official={latest.official} />
        </section>
        <section className="s-solana">
          {day.isToday ? (
            <OnSolana solana={solana} street={latest.street} />
          ) : (
            <>
              <h2>On Solana</h2>
              <p className="muted">
                Solana’s supply and the Orca pool are read live, so they’re on <Link href="/">today’s page</Link>{" "}
                only.
              </p>
            </>
          )}
        </section>
      </Sheet>

      <div className="below">
        <DayNav prev={day.prev} next={day.isToday ? null : day.next} upcoming={upcomingDay(day)} />
        <ShareToday
          text={shareText(day)}
          path={`/d/${day.iso}`}
          label={day.isToday ? "Tear off and share today" : "Share this day"}
          iso={day.iso}
        />
      </div>

      <Footer isoDate={day.iso} />
    </main>
  );
}

/** The sheet with one message in it, for when there is no rate to show. */
export function EmptyView({ message }: { message: string }) {
  return (
    <main className="page">
      <header className="top">
        <div className="ui brand">Aboki rate</div>
      </header>
      <Sheet>
        <section className="s-hero">
          <p className="empty">{message}</p>
        </section>
      </Sheet>
      <Footer />
    </main>
  );
}
