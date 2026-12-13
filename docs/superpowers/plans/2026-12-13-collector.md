# Collector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every 5 minutes, record one snapshot of the street rate (Luno), the official
baseline and cNGN in Upstash Redis. It runs from a deployed route triggered by QStash,
with a laptop script running alongside it tonight.

**Architecture:**
- Pure parsers turn upstream JSON into typed rows.
- `collectSnapshot` calls the three upstreams in parallel and never throws; failures
  go in `errors`.
- `saveSnapshot` writes to a Redis sorted set.
- One handler function holds all route logic, and `app/api/collect/route.ts` only
  wires it up. The laptop script reuses `collectSnapshot` and `saveSnapshot`.

**Tech Stack:** Next.js 16 (App Router, TS, Tailwind), `@upstash/redis`, Vitest, tsx.

**Spec:** `docs/superpowers/specs/2026-12-13-collector-design.md`

## Global Constraints

- Server-side only. No `NEXT_PUBLIC_` variables. Keys are read from `process.env`
  inside `lib/` or `app/api/`.
- `.env*` and `data/` are gitignored before any commit.
- Bucket size is 300 000 ms. Redis keys are `aboki:snapshots` (sorted set; score = `ts`,
  member = JSON) and `aboki:last:<source>`.
- Snapshot `v: 1`. Source is `'vercel' | 'laptop'`.
- Each upstream call has a 10 s timeout.
- CoinGecko endpoints:
  - `/exchanges/luno/tickers?coin_ids=tether,usd-coin`
  - `/simple/price?ids=tether,usd-coin,compliant-naira&vs_currencies=ngn,usd&include_24hr_vol=true&include_last_updated_at=true`
- Luno endpoint: `https://api.luno.com/api/1/tickers?pair=USDTNGN&pair=USDCNGN`.
- CoinGecko plans:
  - `public`: `https://api.coingecko.com/api/v3`, no header.
  - `demo`: same URL, with header `x-cg-demo-api-key`.
  - `pro`: `https://pro-api.coingecko.com/api/v3`, with header `x-cg-pro-api-key`.
  - The default is `public`.

## Review Focus

1. CoinGecko keyless API returns 429 (shared Vercel IPs). Expected: the error is recorded,
   the snapshot has no venues, and the route returns 502 so QStash retries. Tested in
   Task 2.
2. An upstream hangs. Expected: it aborts at 10 s, the other upstreams still land, and
   the error is recorded. Tested in Task 2.
3. `COLLECT_SECRET` is missing in the deployment. Expected: the route returns 500 and
   never collects, rather than running open. Tested in Task 3.
4. The bearer header is missing or wrong. Expected: 401 and no collection. Tested in
   Task 3.
5. Luno returns number strings, or CoinGecko returns a stale ticker. Expected: values
   are numeric, stale tickers are kept with `isStale: true`, and junk rows are dropped.
   Tested in Task 1.

---

### Task 1: Scaffold, types and parsers

**Files:**
- Create: the Next app via `create-next-app` (TS, Tailwind, ESLint, App Router, no src dir, `@/*` alias, npm, git disabled), then `git init`
- Create: `lib/collector/types.ts`, `lib/collector/parse.ts`, `lib/collector/coingecko.ts`
- Create: `tests/fixtures/cg-luno-tickers.json`, `cg-simple-price.json`, `luno-tickers.json` (copied from tonight's real responses)
- Test: `tests/parse.test.ts`, `tests/coingecko.test.ts`
- Modify: `.gitignore` (add `data/`), `package.json` (scripts `test`, `collect:local`, `collect:import`, `collect:status`)

**Interfaces (produces):**
```ts
type Venue = { exchange: string; base: 'USDT' | 'USDC'; target: 'NGN'; last: number; volumeBase: number;
  volumeUsd: number | null; convertedLastUsd: number | null; spreadPct: number | null;
  lastTradedAt: string | null; isStale: boolean; isAnomaly: boolean }
type LunoTicker = { pair: string; bid: number; ask: number; lastTrade: number; volume24h: number; ts: number; status: string }
type Official = { usdtNgn: number; usdcNgn: number; usdtUsd: number; usdcUsd: number; updatedAt: number }
type Cngn = { ngn: number; usd: number; volume24hUsd: number | null; updatedAt: number }
type Source = 'vercel' | 'laptop'
type Snapshot = { v: 1; ts: number; bucket: number; source: Source; venues: Venue[]; luno: LunoTicker[];
  official: Official | null; cngn: Cngn | null; errors: string[] }
parseCoinGeckoTickers(json: unknown): Venue[]            // target NGN, base USDT|USDC only
parseSimplePrice(json: unknown): { official: Official | null; cngn: Cngn | null }
parseLunoTickers(json: unknown): LunoTicker[]            // drops rows whose numbers don't parse
coingeckoRequest(path: string, env?: Record<string, string | undefined>): { url: string; headers: Record<string, string> }
```

- [ ] Write tests:
  - Luno fixture: `parseCoinGeckoTickers` returns 2 rows.
    - USDT: `last === 1492.59`, `volumeBase === 86710.357`, `volumeUsd === 94296`, `isStale === false`.
    - USDC: `isStale === true`.
  - `{tickers:[{base:'BTC',target:'NGN',last:1}]}` → `[]`.
  - `parseSimplePrice(fixture)`:
    - `official.usdtNgn === 1372.62`
    - `cngn.ngn === 0.937496`
    - `cngn.volume24hUsd ≈ 5026.78`
  - `parseSimplePrice({})` → both null.
  - `parseLunoTickers(fixture)` gives USDTNGN with `lastTrade === 1492.59` and `volume24h === 86822.501`, and a row with `bid:'abc'` is dropped.
  - `coingeckoRequest('/ping', {COINGECKO_API_PLAN:'pro', COINGECKO_API_KEY:'k'})` → url starts with the pro base and the header is `x-cg-pro-api-key: k`.
  - With `{}` → public base, no headers.
- [ ] Run `npx vitest run`. Expected: FAIL (modules missing).
- [ ] Implement `types.ts`, `parse.ts` and `coingecko.ts` with the signatures above.
- [ ] Run `npx vitest run`. Expected: PASS.

### Task 2: collectSnapshot

**Files:** Create `lib/collector/collect.ts`. Test `tests/collect.test.ts`.

**Interfaces:**
- Consumes: Task 1 parsers and `coingeckoRequest`.
- Produces:
```ts
BUCKET_MS = 300_000
bucketOf(ts: number): number                 // floor(ts / BUCKET_MS) * BUCKET_MS
isComplete(s: Snapshot): boolean             // has a USDT venue or USDTNGN luno row, and official !== null
collectSnapshot(source: Source, opts?: { now?: number; fetchImpl?: typeof fetch; env?: Record<string, string | undefined> }): Promise<Snapshot>
```

- [ ] Write tests with a fake `fetchImpl` routed by URL substring:
  - **All three return the fixtures:** 2 venues, 2 luno rows, official and cngn set, `errors` empty, `isComplete === true`, and `bucket === bucketOf(now)`.
  - **Tickers return HTTP 429:** `venues` is empty, `errors` contains `'coingecko-tickers: HTTP 429'`, and `luno` and `official` are still set.
  - **Simple-price rejects with an `AbortError`:** `official === null`, an error matching `/coingecko-price: .*abort/i`, and `isComplete === false`.
- [ ] Run. Expected: FAIL.
- [ ] Implement. Use `Promise.allSettled` with `AbortSignal.timeout(10_000)` per call. Error label format: `'<name>: HTTP <status>'` or `'<name>: <error.name or message>'`.
- [ ] Run. Expected: PASS.

### Task 3: Store, handler, route

**Files:** Create `lib/collector/store.ts`, `lib/collector/handler.ts`, `app/api/collect/route.ts`. Test `tests/store.test.ts`, `tests/handler.test.ts`.

**Interfaces:**
- Consumes: `collectSnapshot`, `isComplete`, `Snapshot`.
- Produces:
```ts
KEYS = { snapshots: 'aboki:snapshots', last: (s: Source) => `aboki:last:${s}` }
type RedisLike = { zadd(key: string, m: { score: number; member: string }): Promise<unknown>;
  set(key: string, v: string): Promise<unknown>; zcard(key: string): Promise<number>; get(key: string): Promise<unknown> }
getRedis(env?): Redis | null                 // null when UPSTASH_REDIS_REST_URL/TOKEN missing
saveSnapshot(redis: RedisLike, s: Snapshot): Promise<void>
getStatus(redis: RedisLike): Promise<{ count: number; lastBySource: Record<Source, number | null> }>
handleCollect(req: Request, deps: { secret: string | undefined; collect: () => Promise<Snapshot>;
  save: ((s: Snapshot) => Promise<void>) | null }): Promise<Response>
```
- Response contract for `handleCollect`:

| Condition | Response | Collects? |
|---|---|---|
| No secret | 500 `{error:'COLLECT_SECRET not set'}` | No |
| Header ≠ `Bearer <secret>` | 401 | No |
| `save` is null | 500 `{error:'Redis not configured'}` | No |
| Otherwise, complete | 200 `{ok:true, bucket, complete:true, errors}` | Yes, then saves |
| Otherwise, incomplete | 502 with the same body and `ok:false`, still saved | Yes, then saves |

- [ ] Write tests:
  - **saveSnapshot** with an in-memory fake: it calls `zadd('aboki:snapshots', {score: ts, member: JSON.stringify(s)})` and `set('aboki:last:laptop', String(ts))`.
  - **getStatus** returns the count and parses the last timestamps.
  - **handleCollect:** one case per row of the table above. Each asserts the status code and whether `collect` and `save` were called.
- [ ] Run. Expected: FAIL.
- [ ] Implement.
  - The route exports `GET` and `POST`, plus `runtime = 'nodejs'`, `dynamic = 'force-dynamic'` and `maxDuration = 30`.
  - Both handlers call `handleCollect(req, { secret: process.env.COLLECT_SECRET, collect: () => collectSnapshot('vercel'), save })`.
- [ ] Run `npx vitest run` and `npx tsc --noEmit` and `npm run build`. Expected: all PASS.

### Task 4: Laptop script, import, status — then start it

**Files:** Create `scripts/collect-local.ts`, `scripts/import-jsonl.ts`, `scripts/collect-status.ts`.

**Behaviour:**
- **collect-local:**
  - Loads `.env.local` if present (`process.loadEnvFile`).
  - Runs `collectSnapshot('laptop')` now, then at every bucket boundary + 15 s.
  - Appends each snapshot as one line to `data/snapshots.laptop.jsonl`.
  - Also calls `saveSnapshot` when `getRedis()` is non-null.
  - Logs one line per tick: `ISO time · USDT/NGN last · official · premium % · errors count · redis yes/no`.
  - Never exits on a failed tick.
- **import-jsonl:** `saveSnapshot` for every line of the given file. Idempotent, because identical members dedupe in the sorted set. Prints the count.
- **collect-status:** prints `getStatus` output.

- [ ] Run `npm run collect:local` once to check the first tick prints a premium near +8–9% and writes a line. Then leave it running in a terminal tab.
- [ ] Stop and restart it once `.env.local` has the Upstash variables. The log must show `redis yes`.

### Task 5: Deploy and schedule (needs the user's accounts)

- [ ] The user creates an Upstash Redis database and gets the QStash token (same account), and creates a Vercel project. Claude does not create accounts.
- [ ] Set `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `COLLECT_SECRET` (random 32 bytes, hex), `COINGECKO_API_PLAN` (and the key when it exists) in `.env.local` and on Vercel.
- [ ] Deploy. Check that `curl -H "Authorization: Bearer $COLLECT_SECRET" https://<app>/api/collect` returns 200, and without the header returns 401.
- [ ] Create the QStash schedule:
  - Destination `https://<app>/api/collect`, cron `*/5 * * * *`.
  - Header `Upstash-Forward-Authorization: Bearer <secret>`.
- [ ] After 10 minutes, `npm run collect:status` shows a fresh `lastBySource.vercel`. Then stop the laptop script and run `npm run collect:import -- data/snapshots.laptop.jsonl`.
