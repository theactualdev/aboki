import { describe, expect, it } from "vitest";
import { refreshPages } from "../lib/collector/refresh";

// 23:18 UTC on 14 Dec is 00:18 WAT on 15 Dec: today's page is the 15th's.
const AFTER_MIDNIGHT_WAT = Date.UTC(2026, 11, 14, 23, 18);

type Call = { url: string; init?: RequestInit };

function recorder(answer: (url: string, init?: RequestInit) => Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = ((url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return answer(url, init);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("refreshPages", () => {
  it("asks for the home page and today's WAT day page, uncached", async () => {
    const { calls, fetchImpl } = recorder(async () => new Response("<html></html>"));
    await refreshPages("https://aboki.test", { now: AFTER_MIDNIGHT_WAT, fetchImpl });
    expect(calls.map((c) => c.url).sort()).toEqual(["https://aboki.test/", "https://aboki.test/d/2026-12-15"]);
    for (const c of calls) expect(c.init?.cache).toBe("no-store");
  });

  it("still asks for the other page when one fails, and never throws", async () => {
    const { calls, fetchImpl } = recorder(async (url) => {
      if (url.endsWith("/")) throw new Error("fetch failed");
      return new Response("<html></html>");
    });
    await expect(refreshPages("https://aboki.test", { now: AFTER_MIDNIGHT_WAT, fetchImpl })).resolves.toBeUndefined();
    expect(calls.map((c) => c.url)).toContain("https://aboki.test/d/2026-12-15");
  });

  it("gives up on a page that doesn't answer in time, so the collector isn't held to its limit", async () => {
    const { fetchImpl } = recorder(
      (_url, init) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
        }),
    );
    const started = Date.now();
    await refreshPages("https://aboki.test", { now: AFTER_MIDNIGHT_WAT, fetchImpl, timeoutMs: 50 });
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
