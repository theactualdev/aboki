import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { rateSentence, shareMetadata } from "@/lib/card/meta";
import { FIRST_DAY } from "@/lib/rates/day";
import { watParts } from "@/lib/rates/format";
import { loadCngn, loadDay, loadSolana } from "@/lib/rates/load";
import { DayView, EmptyView } from "../../components/DayView";

// The whole sheet depends on the date, so a navigation here waits for the (cached) day rather than
// flashing a placeholder sheet.
export const instant = false;

// Cache Components needs one sample to prerender; other days render on first request and are kept.
export async function generateStaticParams() {
  return [{ date: FIRST_DAY }];
}

export async function generateMetadata({ params }: PageProps<"/d/[date]">): Promise<Metadata> {
  const { date } = await params;
  const result = await loadDay(date);
  if (result.kind !== "day") return {};
  const day = result.day;
  const p = watParts(day.rates.latest.ts);
  const title = `Aboki rate for ${p.weekday} ${p.day} ${p.month} ${p.year}`;
  const description = rateSentence(day);
  return { title, description, alternates: { canonical: `/d/${day.iso}` }, ...shareMetadata(day, title, description) };
}

export default async function DayPage({ params }: PageProps<"/d/[date]">) {
  const { date } = await params;
  const result = await loadDay(date);
  if (result.kind === "missing") notFound();
  if (result.kind === "unavailable") {
    return <EmptyView message="The rate store didn’t answer just now, so this day can’t be shown. Try again in a minute." />;
  }
  const { day } = result;
  const [cngn, solana] = await Promise.all([loadCngn(), day.isToday ? loadSolana() : null]);
  return <DayView day={day} cngn={cngn} solana={solana} />;
}
