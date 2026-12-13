# Collector: short design

Date: 2026-12-13 · Status: approved in conversation, build tonight

## Why

The street-rate history exists only from the moment we start recording it. CoinGecko
returns Luno's USDT/NGN price live, with no history, and Luno's public trades
endpoint returns nothing, so there is no backfill. The collector starts recording
tonight. By submission (Tue 15 Dec, 22:00 WAT) it will hold about 48 hours of real
street-rate data at 5-minute resolution, and it keeps running after the hackathon.

The rest of the app (headline, chart, calculator, Solana panel, share card) gets its
own design once the collector is writing.

## Goals

- One snapshot every 5 minutes, containing:
  - **Street rate:** every NGN ticker for USDT and USDC on Luno, from CoinGecko
    `/exchanges/luno/tickers?coin_ids=tether,usd-coin`. Fields kept: `last`, 24h
    `volume` (base units) and `converted_volume.usd`, `converted_last.usd`,
    `bid_ask_spread_percentage`, `last_traded_at`, `is_stale`, `is_anomaly`.
  - **Luno 24h volume and order book top:** Luno's own public
    `/api/1/tickers?pair=USDTNGN&pair=USDCNGN` (bid, ask, last trade,
    `rolling_24_hour_volume`). This is a cross-check and a fallback if CoinGecko's
    ticker is stale or missing.
  - **Official baseline:** CoinGecko `/simple/price` for `tether` and `usd-coin` in
    `ngn` and `usd`. This is USD converted with a forex feed, which tracks the
    official window.
  - **cNGN:** `compliant-naira` in `ngn` and `usd`, with 24h volume, from the same
    `/simple/price` call.
- Stored in Upstash Redis.
- Triggered by an Upstash QStash schedule (`*/5 * * * *`) that calls
  `/api/collect` on the deployed site with `Authorization: Bearer $COLLECT_SECRET`.
  QStash forwards it through the `Upstash-Forward-Authorization` header.
- A laptop script runs the same collection code in parallel tonight. It stops once
  the deployed route has confirmed its first write. It also appends every snapshot
  to a local JSONL file, so collection starts before Upstash is even set up. An
  import script later loads that file into Redis.

## Non-goals

- No UI and no public read API yet. Those come with the app design.
- No multi-venue averaging. The label is "street rate (Luno)". The schema keeps a
  list of venues, so adding one later is data, not a migration.
- No CBN scraping (it gets one manual check, recorded in the README) and no backfill.
- Binance P2P is never used (terms of service).

## Anti-goals

- An API key or secret reaching the client bundle.
- Silent gaps. Every failed upstream call is recorded in the snapshot's `errors`.
  A tick with no street rate or no baseline returns HTTP 502, so QStash retries
  and the failure shows up in its logs.
- Losing a whole snapshot because one upstream failed. Partial snapshots are still
  stored.

## Approaches considered (scheduler)

| Option | Trade-off | Outcome |
|---|---|---|
| Upstash QStash schedule calling a bearer-protected route | Free, on the same Upstash account as the database, doesn't sleep | **Picked** |
| Vercel Pro cron | Simplest, but $20/month for a hackathon. Vercel Hobby crons run only daily (±59 min) | Rejected: cost |
| Laptop script only | Nothing to set up, but every sleep or power cut leaves a gap | Kept only as a parallel backup tonight |

## Decisions

Decided by the user:

- Use QStash with a bearer secret.
- Store Luno's 24h volume with every snapshot.
- Run the laptop script in parallel until the deployed route's first write.
- Use the label "street rate (Luno)", not a weighted average.
- The chart moment is the cNGN premium rising from about 2.3% (mid-Oct) to about 6.7% (now).

Builder's calls (Claude), open to correction:

- **Storage layout:**
  - One sorted set, `aboki:snapshots`. The score is the timestamp in ms; the member
    is the snapshot JSON.
  - Both writers (deployed and laptop) write. Readers dedupe per 5-minute bucket,
    preferring complete snapshots, then the `vercel` source.
  - `aboki:last:<source>` holds the last successful write time for each source.
    That key is how we confirm the deployed route's first write.
- **Snapshot schema is versioned** (`v: 1`):
  `{ v, ts, bucket, source, venues[], luno[], official{}, cngn{}, errors[] }`.
- **CoinGecko access** works server-side only, through `COINGECKO_API_KEY` and
  `COINGECKO_API_PLAN`:
  - `public`: no key. Used tonight.
  - `demo`: `api.coingecko.com` with `x-cg-demo-api-key`.
  - `pro`: `pro-api.coingecko.com` with `x-cg-pro-api-key`, for the Analyst key.
  - Switching plans is a change of environment variables only.
- **Upstream calls per tick:** two to CoinGecko and one to Luno, run in parallel,
  each with a 10-second timeout. That is 576 CoinGecko calls a day.
- **The route accepts GET and POST**, with Node runtime and `dynamic = 'force-dynamic'`
  (never cached).
- **Next.js 16** (current, 16.5.1) instead of 14. Next 14 is out of security support,
  and current shadcn/ui expects Tailwind v4. The collector code is the same in either,
  so pinning 14 later is cheap if wanted.
- **npm** as the package manager and **Vitest** for tests. The parsers are tested
  against real responses recorded tonight.

## Environment variables

| Name | Where | Purpose |
|---|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Vercel + `.env.local` | Redis |
| `COLLECT_SECRET` | Vercel + `.env.local` + QStash header | Protects `/api/collect` |
| `COINGECKO_API_KEY`, `COINGECKO_API_PLAN` | Vercel + `.env.local` | CoinGecko access |

`.env*` is gitignored before the first commit.

## Done when

- `/api/collect` on the deployed site returns 200 and writes a snapshot.
- The QStash schedule has fired at least twice, and `aboki:last:vercel` is fresh.
- The laptop script has been stopped. Its JSONL has been imported into Redis.
