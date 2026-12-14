import { watParts } from "../rates/format";

const TIMEOUT_MS = 8_000;

/**
 * Asks for the pages a visitor lands on: the home page and today's day page. Vercel drops a cached
 * page that goes 10 minutes without a visit and serves the copy made at deploy time instead, so a
 * quiet site would show a rate as old as the deploy. Asked for after every reading, the cached
 * copies are rebuilt from the newest one. Never throws: a page that fails is asked for again at the
 * next reading.
 */
export async function refreshPages(
  origin: string,
  opts: { now?: number; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<void> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const today = watParts(opts.now ?? Date.now()).isoDate;
  await Promise.allSettled(
    ["/", `/d/${today}`].map(async (path) => {
      const res = await fetchImpl(new URL(path, origin).toString(), {
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      await res.arrayBuffer();
    }),
  );
}
