import { timingSafeEqual } from "node:crypto";
import { isComplete } from "./collect";
import type { Snapshot } from "./types";

export type CollectDeps = {
  secret: string | undefined;
  collect: () => Promise<Snapshot>;
  save: ((s: Snapshot) => Promise<void>) | null;
  /** Rebuilds the cached pages from the reading just saved. */
  refresh: () => Promise<void>;
};

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

function bearerMatches(req: Request, secret: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** All of /api/collect's logic. The route only wires in env, collector and Redis. */
export async function handleCollect(req: Request, deps: CollectDeps): Promise<Response> {
  const secret = deps.secret?.trim();
  if (!secret) return json({ error: "COLLECT_SECRET not set" }, 500);
  if (!bearerMatches(req, secret)) return json({ error: "unauthorized" }, 401);
  if (!deps.save) return json({ error: "Redis not configured" }, 500);

  const snapshot = await deps.collect();
  await deps.save(snapshot);
  // A failed refresh doesn't fail the call: the reading is saved, and the next one refreshes again.
  await deps.refresh().catch(() => undefined);
  const complete = isComplete(snapshot);
  return json(
    { ok: complete, bucket: snapshot.bucket, complete, errors: snapshot.errors },
    complete ? 200 : 502,
  );
}
