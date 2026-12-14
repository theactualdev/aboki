import type { Metadata } from "next";
import type { Day } from "../rates/day";
import { watParts } from "../rates/format";
import { cardModel } from "./model";

/** The share preview for a day: its card as the Open Graph and X image, with the rate as alt text. */
export function shareMetadata(day: Day, title: string, description: string): Metadata {
  const m = cardModel(day);
  const image = {
    url: `/d/${day.iso}/card.png`,
    width: 1200,
    height: 630,
    alt: `Street dollar rate on Luno: ${m.rate}, ${m.ring} ${m.rest}. ${m.dateLine}.`,
  };
  return {
    openGraph: { title, description, siteName: "Aboki rate", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** "₦1,495.05 on the street (Luno) at 08:25 WAT, 8.73% above the official ₦1,375.06." */
export function rateSentence(day: Day): string {
  const m = cardModel(day);
  return `${m.rate} on the street (Luno) at ${watParts(day.rates.latest.ts).time} WAT, ${m.ring} ${m.rest}.`;
}
