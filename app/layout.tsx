import type { Metadata, Viewport } from "next";
import { Anybody, Literata } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

// Anybody: condensed numerals that read like a tear-off calendar, plus plain UI text. Literata: prose.
// latin-ext carries the naira sign (U+20A6).
const anybody = Anybody({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-anybody",
});

const literata = Literata({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  variable: "--font-literata",
});

export const metadata: Metadata = {
  metadataBase: new URL(`https://${SITE}`),
  title: "Aboki rate",
  description:
    "What a dollar really costs in naira today: Luno's street rate against the official rate, the on-chain cNGN premium over 90 days, and what your naira is worth.",
};

export const viewport: Viewport = {
  themeColor: "#D9DBE2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${anybody.variable} ${literata.variable}`}>
      <body>{children}</body>
    </html>
  );
}
