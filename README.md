# Aboki

The real naira–dollar rate.

What a dollar really costs in naira today. Aboki rate reads the street rate that dollar
stablecoins trade at in Nigeria, sets it against the official rate, and shows how far apart
the two have moved over 90 days, on-chain.

- Live: <https://aboki-ten.vercel.app>
- A day's page: <https://aboki-ten.vercel.app/d/2026-12-14>
- That day's share card: <https://aboki-ten.vercel.app/d/2026-12-14/card.png>

Data by CoinGecko API.

## Why

In Nigeria the price of a dollar depends on where you buy it. Banks quote the official rate.
On the street, bureau de change traders, popularly called *aboki* (Hausa for "friend"), quote
their own, and for anyone who can't get dollars at the bank, that is the price. USDT trades against the naira on Luno
around the clock, in public, so that street price can now be read every few minutes instead of
asked for.

Aboki rate reads it through the CoinGecko API, compares it with the official rate, and keeps a
page for every day, so a rate someone shares today can still be checked next week.

## What the page shows

- **Today's rate:** Luno's USDT/NGN price, how far it sits above the official rate, and how
  that premium moved since about 24 hours earlier.
- **The premium chart:** 48 hours, 7 days or 90 days, each with the same two lines on one
  scale: the street premium collected every 5 minutes (red), and the on-chain premium of the
  naira stablecoin cNGN, priced in naira through the dollar (grey: hourly, or one point a day
  over 90 days).
- **A converter:** naira to USDC (or back) at the street rate and at the official rate, and
  what the gap costs you.
- **On Solana today:** USDC and USDT supply on Solana, and the naira rate quoted by the Orca
  cNGN/USDC pool, with its depth and 24-hour volume.
- **A page and a share card for every day:** `/d/YYYY-MM-DD` shows that day's last rate, and
  `/d/YYYY-MM-DD/card.png` is its 1200×630 card, used as the link preview on WhatsApp and X
  and downloadable with "Save image".

![Today's rate: the street price, the official rate and the premium](docs/screenshots/01-headline.png)
*Today's rate: Luno's street price, the official rate, and the premium between them.*

![The premium chart on 90 days, with the readout open](docs/screenshots/02-chart-90d.png)
*The chart on 90 days, with the readout open on 12 December.*

![The share card for 14 December 2026](docs/screenshots/03-share-card.png)
*The share card for 14 December, as served at `/d/2026-12-14/card.png`.*

## How it uses the CoinGecko API

| Endpoint | What for | How often |
|---|---|---|
| `/exchanges/luno/tickers?coin_ids=tether,usd-coin` | The street rate: Luno's last USDT/NGN price | Every 5 minutes, by the collector |
| `/simple/price?ids=tether,usd-coin,compliant-naira&vs_currencies=ngn,usd` | The official rate (USDT priced in naira) and cNGN's price | Every 5 minutes, by the collector |
| `/coins/compliant-naira/market_chart?vs_currency=ngn&days=90` | The cNGN premium: hourly for the 48-hour and 7-day views, daily over 90 days | At most hourly, kept in Redis |
| `/onchain/networks/solana/pools/DdYMJgiucDr2VuTrYceYDDgGsUAtihvAkUdPjFjYm6ZS` | The Orca cNGN/USDC pool: price, depth, volume | At most hourly, kept in Redis |

With a key (`COINGECKO_API_KEY`, plan `analyst` here) calls go to `pro-api.coingecko.com` with
the `x-cg-pro-api-key` header; plan `demo` uses the public host with the demo header; with no
key the app falls back to the keyless public API and to GeckoTerminal for the pool. The key
stays on the server: it is read only in route handlers and cached server functions, and the
built client bundle has been checked for it.

## How it uses Solana

- **Stablecoin supply:** `getTokenSupply` on Solana mainnet RPC for the USDC
  (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) and USDT
  (`Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`) mints, shown in dollars and in naira at the
  street rate.
- **The on-chain naira rate:** the Orca cNGN/USDC pool on Solana, read through CoinGecko's
  on-chain API. The page reads the pool's price as naira per dollar and says when the pool is
  too shallow (under $1 million) to be more than a quote.

## How the numbers are worked out

- **Street rate:** the last price of USDT/NGN on Luno, from CoinGecko's tickers. The collector
  also stores Luno's own public ticker for the same market, used when CoinGecko's is missing.
- **Official rate:** CoinGecko's price of USDT in naira, which is the dollar priced at the forex
  rate. See below for how it compares with the CBN's.
- **Premium:** street ÷ official − 1.
- **cNGN premium:** cNGN is meant to be worth ₦1. Priced in naira through the dollar, it comes
  out below ₦1 when the dollar costs more on-chain than at the forex rate, so the premium is
  1 ÷ price − 1, taken as the median of each UTC day.
- **The change line:** against the collected rate nearest 24 hours earlier.
- **Days** are Lagos (WAT, UTC+1) calendar days. A day's rate is the last one collected that day.

### The official rate against the CBN's

On Monday 14 December 2026 the CBN's published central rate for the US dollar was ₦1,397.03
(buying ₦1,396.53, selling ₦1,397.53; from the CBN's exchange-rate data at cbn.gov.ng). Over
the 130 readings collected that day up to 17:35 WAT, CoinGecko's price of USDT in naira had a median of
₦1,376.99 (₦1,374.98 to ₦1,382.11), with USDT itself at $0.9994 to $0.9996.

So the official rate here runs about 1.5% below the CBN's, and the premiums read about 1.5
points higher than they would against the CBN's rate: on 14 December the median street rate,
₦1,494.51, was 8.53% above CoinGecko's official rate and 6.98% above the CBN's.

The page keeps CoinGecko's figure because it updates with every reading, so the premium can be
drawn every 5 minutes; the CBN publishes once per business day. The page's footer says so.

## Collection and history

An Upstash QStash schedule calls `/api/collect` every 5 minutes with a bearer secret. Each
call fetches the CoinGecko and Luno figures in parallel and stores one snapshot in an Upstash
Redis sorted set, with any failed source named in the snapshot. It also stores a compact point
(time and the two rates, about a tenth of the size) in a second sorted set, which is what the
pages read; full snapshots are read only for the time before the points began. A reading with
no street rate or no official rate answers 502, so QStash retries it. After saving, the collector
asks for the home page and today's day page, so they're rebuilt from the new reading. Vercel drops
a cached page that goes 10 minutes without a visit and serves the copy made at deploy time, so
without this, the first visitor after a quiet spell saw a rate as old as the deploy.

The street-rate history starts at 23:30 WAT on 13 December 2026. There are no readings between
00:35 and 07:40 WAT on 14 December, when the first collector ran on a laptop that went to
sleep. CoinGecko's tickers only give the current price, so a missed reading can't be recovered.

## Limits

- **One exchange.** The street rate is Luno's alone. Quidax and Busha also trade USDT against
  the naira but aren't on CoinGecko, so there's no average across exchanges. It is Luno's last
  trade, before Luno's spread and fees.
- **A stablecoin isn't a cash dollar.** USDT tracks the dollar (it traded at $0.9994 to $0.9996
  on 14 December), but cash dollars from a bureau de change, or a card payment abroad, can cost
  a different amount. The converter treats USDC, USDT and a dollar as the same.
- **"Official" is CoinGecko's forex price,** not the CBN's. It runs about 1.5% below the CBN's
  central rate, so the premiums read about 1.5 points higher than they would against it.
- **The grey line is cNGN's, not Luno's.** The street rate has only been collected since 13
  December and CoinGecko's tickers keep no history, so the chart's longer history is cNGN's
  premium, a different market. The two don't match: on 15 December the chart had cNGN at 7.09%
  and the street at 9.65%.
- **The on-chain rate is a quote.** The Orca cNGN/USDC pool is small (on 15 December it held
  $47.0k and traded $208 in 24 hours), so a swap of a few thousand dollars would move its
  price. The page says so next to it.
- **Delay and gaps.** A reading is taken every 5 minutes, so the rate shown can be about 5
  minutes old; the page prints its time. History starts at 23:30 WAT on 13 December, with the
  hours missed on 14 December noted above, and a missed reading can't be recovered.

## How it's built

- Next.js 16 (App Router, Cache Components) on Vercel, React 19, TypeScript, Vitest.
- `lib/collector/`: the collector behind `/api/collect` (CoinGecko, Luno, Redis).
- `lib/rates/`: reading snapshots back, picking the day's rate, cNGN and Solana figures. Data
  functions use `'use cache'`; the hourly upstreams are also read through Redis, because a
  serverless host doesn't keep that cache between requests.
- `lib/chart/`: the chart's geometry and its three views, worked out on the server.
- `lib/card/` and `app/d/[date]/card.png/`: the share card, drawn with `next/og`. Its fonts
  are static TTF subsets in `assets/fonts`, since the renderer can't use variable-font axes.
- `docs/superpowers/specs/`: the design notes for the collector, the page and the day pages.

## Run it locally

Needs Node.js 22. Put these in `.env.local`:

| Variable | Needed for |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Reading and storing snapshots (required) |
| `COINGECKO_API_KEY`, `COINGECKO_API_PLAN` | A CoinGecko key and its plan (`demo`, or `analyst`/`pro`); leave both out for the keyless API |
| `COLLECT_SECRET` | Protecting `/api/collect` |

```bash
npm install
npm run dev              # the site on http://localhost:3000
npm test                 # the Vitest suite
npm run collect:local    # collect every 5 minutes from this machine
npm run collect:status   # how many snapshots Redis holds, and when each source last wrote
npm run collect:import -- data/snapshots.laptop.jsonl   # load a local collector file into Redis
```

## Credits

- CoinGecko API: the market data and the Orca pool's on-chain data.
- Luno: the USDT/NGN market, read through CoinGecko (Luno's public API is the fallback).
- cNGN / Orca: the on-chain naira rate, from the Orca cNGN/USDC pool on Solana.
- Solana mainnet RPC: USDC and USDT supply on Solana.
- The CBN's published exchange rates: the comparison with the official rate above.
- Upstash: Redis and QStash.
- Vercel: hosting.
- Fonts: Anybody by Tyler Finck (ETC) and Literata by TypeTogether, both under the SIL Open
  Font License 1.1.

Data by CoinGecko API.
