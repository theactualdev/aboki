import { describe, expect, it } from "vitest";
import { KEYS, getRedis, getStatus, saveSnapshot, type RedisLike } from "../lib/collector/store";
import type { Snapshot } from "../lib/collector/types";

function memoryRedis() {
  const zsets = new Map<string, Map<string, number>>();
  const strings = new Map<string, string>();
  const redis: RedisLike = {
    async zadd(key, m) {
      const z = zsets.get(key) ?? new Map<string, number>();
      z.set(m.member, m.score);
      zsets.set(key, z);
      return 1;
    },
    async set(key, v) {
      strings.set(key, v);
      return "OK";
    },
    async zcard(key) {
      return zsets.get(key)?.size ?? 0;
    },
    async get(key) {
      return strings.get(key) ?? null;
    },
  };
  return { redis, zsets, strings };
}

const snap = (over: Partial<Snapshot> = {}): Snapshot => ({
  v: 1,
  ts: 1797200262000,
  bucket: 1797200100000,
  source: "laptop",
  venues: [],
  luno: [],
  official: null,
  cngn: null,
  errors: [],
  ...over,
});

describe("saveSnapshot", () => {
  it("adds the snapshot JSON to the sorted set scored by ts and stamps the source", async () => {
    const { redis, zsets, strings } = memoryRedis();
    const s = snap();
    await saveSnapshot(redis, s);
    expect(KEYS.snapshots).toBe("aboki:snapshots");
    expect(zsets.get("aboki:snapshots")?.get(JSON.stringify(s))).toBe(s.ts);
    expect(KEYS.last("laptop")).toBe("aboki:last:laptop");
    expect(strings.get("aboki:last:laptop")).toBe(String(s.ts));
  });

  it("is idempotent for the same snapshot", async () => {
    const { redis, zsets } = memoryRedis();
    await saveSnapshot(redis, snap());
    await saveSnapshot(redis, snap());
    expect(zsets.get("aboki:snapshots")?.size).toBe(1);
  });
});

describe("getStatus", () => {
  it("reports the count and the last write per source", async () => {
    const { redis } = memoryRedis();
    await saveSnapshot(redis, snap({ ts: 1, source: "laptop" }));
    await saveSnapshot(redis, snap({ ts: 2, source: "vercel" }));
    await saveSnapshot(redis, snap({ ts: 3, source: "vercel" }));
    expect(await getStatus(redis)).toEqual({
      count: 3,
      lastBySource: { laptop: 1, vercel: 3 },
    });
  });

  it("reports null for a source that never wrote", async () => {
    const { redis } = memoryRedis();
    expect(await getStatus(redis)).toEqual({ count: 0, lastBySource: { laptop: null, vercel: null } });
  });

  it("handles Upstash returning numbers instead of strings", async () => {
    const { redis } = memoryRedis();
    redis.get = async () => 42;
    expect((await getStatus(redis)).lastBySource.vercel).toBe(42);
  });
});

describe("getRedis", () => {
  it("returns null when the Upstash env vars are missing", () => {
    expect(getRedis({})).toBeNull();
    expect(getRedis({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" })).toBeNull();
  });

  it("returns a client when both are set", () => {
    expect(
      getRedis({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }),
    ).not.toBeNull();
  });
});

describe("getRedis timeout", () => {
  it("gives up on a store that never answers instead of hanging the page", async () => {
    const { createServer } = await import("node:http");
    const server = createServer(() => {}); // accepts, never answers
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    const redis = getRedis({ UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${port}`, UPSTASH_REDIS_REST_TOKEN: "t" }, { timeoutMs: 200 })!;
    const started = Date.now();
    await expect(redis.get("k")).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(3000);
    server.closeAllConnections();
    server.close();
  });

  it("rides out a store that drops a couple of connections in a row, so a collector write isn't lost to a blip", async () => {
    const { createServer } = await import("node:http");
    let calls = 0;
    const server = createServer((req, res) => {
      calls++;
      if (calls <= 2) return req.socket.destroy(); // dropped connection, as on a socket reset
      res.setHeader("content-type", "application/json");
      // the client batches commands through /pipeline, which answers one result per command
      res.end(JSON.stringify(req.url?.startsWith("/pipeline") ? [{ result: null }] : { result: null }));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    const redis = getRedis({ UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${port}`, UPSTASH_REDIS_REST_TOKEN: "t" })!;
    await expect(redis.get("k")).resolves.toBeNull();
    expect(calls).toBe(3);
    server.closeAllConnections();
    server.close();
  });
});
