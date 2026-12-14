import type { Metadata } from "next";
import { rateSentence, shareMetadata } from "@/lib/card/meta";
import { latestDay } from "@/lib/rates/day";
import { loadCngn, loadRates, loadSolana } from "@/lib/rates/load";
import { DayView, EmptyView } from "./components/DayView";

export async function generateMetadata(): Promise<Metadata> {
  const rates = await loadRates();
  if (!rates) return {};
  const day = latestDay(rates);
  return shareMetadata(day, "Aboki rate: what a dollar costs on the street today", rateSentence(day));
}

export default async function Home() {
  const [rates, cngn, solana] = await Promise.all([loadRates(), loadCngn(), loadSolana()]);
  if (!rates) {
    return (
      <EmptyView message="No street rate has been collected yet, or the store didn’t answer. The collector reads Luno every 5 minutes, so check back shortly." />
    );
  }
  return <DayView day={latestDay(rates)} cngn={cngn} solana={solana} />;
}
