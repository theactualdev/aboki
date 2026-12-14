import { cardModel } from "@/lib/card/model";
import { renderCard } from "@/lib/card/render";
import { FIRST_DAY } from "@/lib/rates/day";
import { loadDay } from "@/lib/rates/load";

// Cache Components needs one sample to prerender; other days render on first request and are kept.
export async function generateStaticParams() {
  return [{ date: FIRST_DAY }];
}

/** The day's 1200×630 share card. */
export async function GET(_req: Request, { params }: RouteContext<"/d/[date]/card.png">) {
  const { date } = await params;
  const result = await loadDay(date);
  if (result.kind === "missing") {
    return new Response("No rates were collected on that day.", { status: 404 });
  }
  if (result.kind === "unavailable") {
    return new Response("The rate store didn’t answer. Try again in a minute.", {
      status: 503,
      headers: { "cache-control": "no-store" },
    });
  }
  return renderCard(cardModel(result.day));
}
