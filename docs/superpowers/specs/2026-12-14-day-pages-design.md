# Day pages and share card: short design

Date: 2026-12-14 · Status: approved by the user ("build it") after a short design in chat.
Builds on [the page design](2026-12-14-page-design.md); the share card look is locked on the
canvas board Pick-card, and the day buttons on Pick-phone.

## Why

A rate that people pass around needs a link that stays true: today's link should still show
today's rate next week, and the preview in WhatsApp or X should carry the number itself. The
page spec left `/d/[date]` and the share image for today (15 Dec deadline, 22:00 WAT).

## Goals

- **`/d/YYYY-MM-DD`:** the same sheet as `/`, for that WAT day.
  - Rate: the last snapshot collected that day ("Rate at 23:55 WAT"). For today it is the
    latest, so `/d/<today>` matches `/`.
  - Change line: against the point nearest 24 hours earlier (the existing `compareWith`).
  - Chart: 48h and 7d end on that day's last point; 90d cNGN stops at that (UTC) day.
  - Converter at that day's rates.
  - On Solana: today only. Supply isn't kept per day, so a past day can't show its own figures.
  - Header: past days show a "Today's rate" link to `/` instead of "Updated N min ago".
  - Past-day wording: "That day a dollar cost … That was …", not "Today … costs".
- **Day buttons** under the sheet, on `/` and day pages: "← Sun 13 Dec" when that day has data;
  the next day as a link when it has data; on today, a dashed disabled pill for tomorrow with
  "Tomorrow's page appears at midnight".
- **No data** (before 13 Dec, future, malformed): a designed not-found page linking to today.
- **Share card** per day, 1200×630, Pick-card exactly: header, date line
  "Weekday D Month YYYY, HH:MM WAT", "Street dollar rate on Luno", the rate, the ringed
  "P% above/below the official ₦Y", the to-scale gap bracket, and the footer
  "Data by CoinGecko API" with "aboki-ten.vercel.app/d/<date>".
- `/` and every day page set it as og:image / twitter large image.
- **Share** shares `/d/<day>`. **Save image** downloads `aboki-rate-<date>.png`.
- **Caching:** past days change at most once a day; today follows the rate.

## Non-goals

- Pages for days before collection began (13 Dec, 23:33 WAT), or Solana figures for past days.
- A calendar or archive index of all days.
- Dark mode, renaming, the README CBN note.

## Anti-goals

- A day page showing a number from another day (for example the latest rate on a past page).
- The card using a fallback font, so the number isn't the narrow Anybody of the design.
- A crawler or share preview getting an error image for a day that has data.

## Approaches

| Option | Trade-off | Outcome |
|---|---|---|
| `next/og` (Satori) from a route handler at `/d/<date>/card.png`, fonts as static TTF files in the repo | Small, fast, cached like a page. Satori can't use variable-font axes, so the narrow Anybody comes as a static instance from Google Fonts (checked: ₦ present, no fvar) | **Picked** |
| `opengraph-image.tsx` file convention under `app/d/[date]` | Adds og tags itself, but the URL carries a hash and `/` would need a second file; Save image wants a plain URL | Rejected |
| Headless-browser screenshot of the card | Pixel-exact HTML, but a ~50 MB browser in a serverless function and seconds per image | Rejected |

## Decided

- Route `/d/[date]` and the card at `/d/[date]/card.png`; same data loader for both.
- A day's data comes from one Redis range read: from 7 days before the day to the end of the
  next day, so the chart, the comparison and the day buttons share it.
- Cache: `'use cache'` with `cacheLife` chosen inside: today ≈ the home page (stale 5 min,
  revalidate 1 min); past days `"days"`; missing or future days `"minutes"` (tomorrow appears
  soon after midnight). Redis failure throws, so it isn't cached; the page then says the store
  didn't answer, as `/` does.

## Builder's calls (Claude), open to correction

- Card scale: Pick-card's window (₦1,350 to ₦1,510 at an official ₦1,375.06), kept in proportion
  to each day's official rate, so a bigger premium draws a longer bracket and cards compare from
  day to day. A street rate outside the window widens it, keeping ₦5 of room past the dot.
- Card fonts: Literata 400/700 and Anybody 400/700 (normal width) and Anybody 700 at 62% width,
  each a static TTF subset (printable ASCII plus ₦ and typographic punctuation) in `assets/fonts`.
- The ring on the card is an SVG laid over the premium text, its stroke corrected for scale.
- Past-day share text: "On Sun 13 Dec a dollar cost ₦X on the street (Luno), P% above the
  official ₦Y." Button: "Share this day" on past days.
- Today's page with no snapshot yet (just after midnight) is a not-found page for those minutes.
- `metadataBase` is `https://aboki-ten.vercel.app`; the card footer prints that host.
