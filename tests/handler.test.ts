import { describe, expect, it, vi } from "vitest";
import { handleCollect } from "../lib/collector/handler";
import type { Snapshot } from "../lib/collector/types";

const complete: Snapshot = {
  v: 1,
  ts: 1797200262000,
  bucket: 1797200100000,
  source: "vercel",
  venues: [
    {
      exchange: "luno", base: "USDT", target: "NGN", last: 1492.59, volumeBase: 86710.357,
      volumeUsd: 94296, convertedLastUsd: 1.087, spreadPct: 0.02947,
      lastTradedAt: "2026-12-13T22:13:10+00:00", isStale: false, isAnomaly: false,
    },
  ],
  luno: [],
  official: { usdtNgn: 1372.62, usdcNgn: 1372.76, usdtUsd: 0.999545, usdcUsd: 0.999643, updatedAt: 1797200219 },
  cngn: null,
  errors: [],
};
const incomplete: Snapshot = { ...complete, official: null, errors: ["coingecko-price: HTTP 429"] };

const req = (auth?: string) =>
  new Request("https://aboki.test/api/collect", {
    method: "POST",
    headers: auth ? { authorization: auth } : {},
  });

function deps(over: { secret?: string | undefined; snapshot?: Snapshot; save?: null; refresh?: () => Promise<void> } = {}) {
  const collect = vi.fn(async () => over.snapshot ?? complete);
  const save = over.save === null ? null : vi.fn(async (_s: Snapshot) => {});
  const refresh = vi.fn(over.refresh ?? (async () => {}));
  return { secret: "secret" in over ? over.secret : "s3cret", collect, save, refresh };
}

describe("handleCollect", () => {
  it("refuses with 500 and never collects when COLLECT_SECRET is unset", async () => {
    const d = deps({ secret: undefined });
    const res = await handleCollect(req("Bearer anything"), d);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "COLLECT_SECRET not set" });
    expect(d.collect).not.toHaveBeenCalled();
  });

  it("returns 401 without an Authorization header", async () => {
    const d = deps();
    const res = await handleCollect(req(), d);
    expect(res.status).toBe(401);
    expect(d.collect).not.toHaveBeenCalled();
  });

  it("returns 401 for the wrong bearer", async () => {
    const d = deps();
    const res = await handleCollect(req("Bearer nope"), d);
    expect(res.status).toBe(401);
    expect(d.collect).not.toHaveBeenCalled();
  });

  it("returns 500 and never collects when Redis is not configured", async () => {
    const d = deps({ save: null });
    const res = await handleCollect(req("Bearer s3cret"), d);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Redis not configured" });
    expect(d.collect).not.toHaveBeenCalled();
  });

  it("collects, saves and returns 200 for a complete snapshot", async () => {
    const d = deps();
    const res = await handleCollect(req("Bearer s3cret"), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, bucket: complete.bucket, complete: true, errors: [] });
    expect(d.save).toHaveBeenCalledWith(complete);
  });

  it("still saves an incomplete snapshot but returns 502 so QStash retries", async () => {
    const d = deps({ snapshot: incomplete });
    const res = await handleCollect(req("Bearer s3cret"), d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      ok: false,
      bucket: incomplete.bucket,
      complete: false,
      errors: ["coingecko-price: HTTP 429"],
    });
    expect(d.save).toHaveBeenCalledWith(incomplete);
  });

  it("refreshes the pages once the reading is saved, so a quiet site never falls back to its deploy-time copy", async () => {
    const d = deps();
    await handleCollect(req("Bearer s3cret"), d);
    expect(d.refresh).toHaveBeenCalledTimes(1);
    expect(d.refresh.mock.invocationCallOrder[0]).toBeGreaterThan(d.save!.mock.invocationCallOrder[0]);
  });

  it("refreshes after an incomplete reading too: the pages still show the last full one", async () => {
    const d = deps({ snapshot: incomplete });
    await handleCollect(req("Bearer s3cret"), d);
    expect(d.refresh).toHaveBeenCalledTimes(1);
  });

  it("still answers 200 when the refresh fails: the reading is saved, so QStash mustn't collect it again", async () => {
    const d = deps({ refresh: async () => { throw new Error("page timed out"); } });
    const res = await handleCollect(req("Bearer s3cret"), d);
    expect(res.status).toBe(200);
  });

  it("doesn't refresh before the secret is checked", async () => {
    const d = deps();
    await handleCollect(req("Bearer nope"), d);
    expect(d.refresh).not.toHaveBeenCalled();
  });
});
