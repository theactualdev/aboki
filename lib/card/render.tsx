import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Card } from "./Card";
import type { CardModel } from "./model";

export const CARD_SIZE = { width: 1200, height: 630 };

// Static instances: Satori can't use variable-font axes, so the narrow Anybody is its own file.
const font = (file: string) => readFile(join(process.cwd(), "assets/fonts", file));
const fonts = Promise.all([
  font("Literata-400.ttf").then((data) => ({ name: "Literata", data, weight: 400 as const, style: "normal" as const })),
  font("Literata-700.ttf").then((data) => ({ name: "Literata", data, weight: 700 as const, style: "normal" as const })),
  font("Anybody-400.ttf").then((data) => ({ name: "Anybody", data, weight: 400 as const, style: "normal" as const })),
  font("Anybody-700.ttf").then((data) => ({ name: "Anybody", data, weight: 700 as const, style: "normal" as const })),
  font("AnybodyNarrow-700.ttf").then((data) => ({
    name: "Anybody Narrow",
    data,
    weight: 700 as const,
    style: "normal" as const,
  })),
]);

/** A day's share card as a PNG response. */
export async function renderCard(model: CardModel, headers?: Record<string, string>): Promise<ImageResponse> {
  return new ImageResponse(<Card model={model} />, { ...CARD_SIZE, fonts: await fonts, headers });
}
