import type { RedisLike } from "../collector/store";

export type StashRedis = Pick<RedisLike, "get" | "set">;

type Entry<T> = { at: number; value: T };

export type ReadThroughOptions<T> = {
  /** A stored value younger than this is used without fetching. */
  maxAgeMs: number;
  now?: number;
  fetch: () => Promise<T | null>;
  /** A fetched value that fails this is never stored, and is shown only when nothing is stored. */
  complete?: (value: T) => boolean;
};

function parseEntry<T>(raw: unknown): Entry<T> | null {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  const e = v as { at?: unknown; value?: unknown } | null;
  if (!e || typeof e.at !== "number" || e.value === undefined || e.value === null) return null;
  return { at: e.at, value: e.value as T };
}

/**
 * The last good value kept in Redis, so upstream APIs are asked at most once per `maxAgeMs`
 * however many server instances render the page. When the upstream fails, the stored value
 * is used however old it is. Without Redis, or when Redis fails, it just fetches. A Redis that
 * failed the read isn't written to, so a store that doesn't answer costs one timeout, not two.
 */
export async function readThrough<T>(
  redis: StashRedis | null,
  key: string,
  opts: ReadThroughOptions<T>,
): Promise<T | null> {
  const now = opts.now ?? Date.now();
  const complete = opts.complete ?? (() => true);
  let store = redis;
  const raw = store
    ? await store.get(key).catch(() => {
        store = null;
        return null;
      })
    : null;
  const stored = parseEntry<T>(raw);
  if (stored && now - stored.at < opts.maxAgeMs) return stored.value;

  const fresh = await opts.fetch();
  if (fresh !== null && complete(fresh)) {
    if (store) await store.set(key, JSON.stringify({ at: now, value: fresh })).catch(() => undefined);
    return fresh;
  }
  return stored?.value ?? fresh;
}
