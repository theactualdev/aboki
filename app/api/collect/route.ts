import { collectSnapshot } from "@/lib/collector/collect";
import { handleCollect } from "@/lib/collector/handler";
import { refreshPages } from "@/lib/collector/refresh";
import { getRedis, saveSnapshot } from "@/lib/collector/store";
import type { Snapshot } from "@/lib/collector/types";

// Node runtime is the default. With Cache Components on, a handler that reads the request
// (here, its Authorization header) runs per request, so no `dynamic` config is needed.
export const maxDuration = 30;

function handler(req: Request): Promise<Response> {
  const redis = getRedis();
  return handleCollect(req, {
    secret: process.env.COLLECT_SECRET,
    collect: () => collectSnapshot("vercel"),
    // Only the deployed collector (VERCEL=1) marks when compact points began; a local hit on this route doesn't.
    save: redis ? (s: Snapshot) => saveSnapshot(redis, s, { live: process.env.VERCEL === "1" }) : null,
    // The project's production address when deployed, so the pages refreshed are the ones visitors get.
    refresh: () => refreshPages(productionOrigin(req)),
  });
}

function productionOrigin(req: Request): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return host ? `https://${host}` : new URL(req.url).origin;
}

export const GET = handler;
export const POST = handler;
