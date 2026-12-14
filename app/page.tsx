import type { Metadata } from "next";
import { rateSentence, shareMetadata } from "@/lib/card/meta";
import { loadCngn, loadHome, loadSolana } from "@/lib/rates/load";
import { DayView, EmptyView } from "./components/DayView";

export async function generateMetadata(): Promise<Metadata> {
  const day = await loadHome();
  if (!day) return {};
  return shareMetadata(day, "Aboki rate: what a dollar costs on the street today", rateSentence(day));
}

export default async function Home() {
  const [day, cngn, solana] = await Promise.all([loadHome(), loadCngn(), loadSolana()]);
  if (!day) {
    return (
      <EmptyView message="No street rate has been collected yet, or the store didn’t answer. The collector reads Luno every 5 minutes, so check back shortly." />
    );
  }
  return <DayView day={day} cngn={cngn} solana={solana} />;
}
