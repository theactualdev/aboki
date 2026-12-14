# Page: short design

Date: 2026-12-14 · Status: look locked on the design canvas (boards Pick-phone,
Pick-desktop and Pick-card); the user said "start building".

## Why

The collector has been writing since 13 December. The page is what judges and
visitors see. The checkpoint is the hero number and the chart running on localhost
with real data by Monday 14 December, 22:00 WAT. Submission is Tuesday 15 December,
22:00 WAT.

## Goals: the page at `/`

- **Header:** "Aboki rate" on the left; "Updated N min ago" on the right.
- **Calendar sheet** for the day of the latest snapshot, in WAT:
  - a big red day number, then the weekday, month and year;
  - "Rate at HH:MM WAT".
- **Hero:**
  - "Today a dollar costs ₦X on the street (Luno)."
  - "That's [ringed: P% more] than the official ₦Y."
  - "Up/Down Z points since HH:MM ..."
- **Chart:** "The premium over 90 days", with a 48 hours / 7 days / 90 days switch.
  - The 90-day view is the cNGN daily premium from CoinGecko, with today's street premium as a red dot.
  - The 48-hour and 7-day views are the collected Luno premium, one point every 5 minutes.
  - The shaded 9–17 Nov band: its percentages are read from the series, not typed in.
  - Hover shows any point.
- **Converter:**
  - naira in;
  - USDC out at the street rate and at the official rate;
  - "The gap costs you ₦N";
  - a "Use USD" switch.
- **On Solana today:**
  - USDC and USDT supply on Solana, from Solana RPC;
  - the Orca cNGN/USDC pool quote, depth and 24h volume, from CoinGecko's on-chain data (GeckoTerminal).
- **Day buttons, share buttons and footer:** the footer says "Data by CoinGecko API" and names the sources.
- **Layout:** one column on phones, as on Pick-phone. From 1000px wide, the two-column sheet from Pick-desktop, with content capped at 1200px.

## Non-goals today

- `/api/og` and `/d/[date]` pages. They come tomorrow; the share and day buttons can point at them now.
- Dark mode.
- The CBN comparison in the README.
- Renaming the product. The name and "official" wording flags are still open with the user.

## Anti-goals

- A number on the page that didn't come from the collector, CoinGecko or Solana.
- The CoinGecko key reaching the client bundle.
- A blank or crashed page when Redis, CoinGecko or Solana RPC fails. Each section shows what it has and says plainly what is missing.

## Approaches (how fresh the page is)

| Option | Trade-off | Outcome |
|---|---|---|
| Read Redis and CoinGecko on every visit (`connection()` + `<Suspense>`) | Always fresh, but every visit spends CoinGecko's keyless rate limit, and a slow upstream slows the page | Rejected |
| `'use cache'` on the data functions with a short life, page prerendered | Fast. Rates refresh in the background each minute; the 90-day series refreshes hourly. The browser shows the snapshot's real age | **Picked** |
| Page shell plus client-side fetch from a JSON route | Loading flashes; share previews and crawlers see an empty page | Rejected |

## Builder's calls (Claude), open to correction

- **Street rate:** CoinGecko's Luno USDT/NGN ticker `last`. If that's missing, Luno's own USDTNGN last trade. **Official:** the snapshot's `official.usdtNgn`.
- **Premium** = street ÷ official − 1. The cNGN daily premium = the median over the day of (1 ÷ cNGN price in NGN − 1). This is the same method the mockups used.
- **Snapshots:** at most one per 5-minute bucket. Prefer complete ones, then the `vercel` source.
- **"Since":** compare with the snapshot nearest 24 hours earlier. If history is shorter, compare with the oldest one. Show its time in WAT.
- **Rounding:** naira rates to 2 decimals. Premium and point changes to 2 decimals. USD to 2 decimals. The naira gap to whole naira.
- **Cache lives:**
  - snapshots: stale 5 min (the minimum for the shared navigation shell), revalidate 60s, expire 10 min;
  - cNGN 90-day history and Solana figures: read through Redis (`aboki:stash:*`), asked upstream at most once an hour, with the last good answer used when the upstream fails; `minutes` in memory on top. (`'use cache'` alone lives in memory, which serverless hosts don't keep between requests.)
- **Fonts:** `next/font/google`, self-hosted:
  - Anybody with the `wdth` axis, for numerals and UI;
  - Literata, for prose;
  - subsets `latin` and `latin-ext`, because ₦ (U+20A6) is only in `latin-ext`.
- **Styling:**
  - tokens and classes copied from the board into `app/globals.css`;
  - Tailwind stays only for its reset;
  - the Unvibe rules from the audit still hold: focus rings, 44px targets, reduced motion.
- **Chart:**
  - inline SVG drawn on the server from pure geometry functions;
  - a small client component for the range switch and hover;
  - no chart library.

## Done when (checkpoint)

- `npm run dev` shows the header, sheet, hero and chart with live data at 390 and 1440 wide.
- `npm test`, `npx tsc --noEmit` and `npm run lint` are clean.
