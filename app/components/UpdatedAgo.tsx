"use client";

import { useSyncExternalStore } from "react";

const TICK = 30_000;

const subscribe = (onChange: () => void) => {
  const id = setInterval(onChange, TICK);
  return () => clearInterval(id);
};

// Stable within each 30-second tick, so React sees the same snapshot until the next one.
const clientNow = () => Math.floor(Date.now() / TICK) * TICK;
const serverNow = () => null;

/** "Updated 3 min ago" from the snapshot time, worked out in the browser; the server renders the clock time. */
export function UpdatedAgo({ ts, time }: { ts: number; time: string }) {
  const now = useSyncExternalStore(subscribe, clientNow, serverNow);
  if (now === null) return <>Updated at {time} WAT</>;
  const mins = Math.max(0, Math.floor((now - ts) / 60_000));
  if (mins < 1) return <>Updated just now</>;
  if (mins < 60) return <>Updated {mins} min ago</>;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return <>Updated {hours} {hours === 1 ? "hour" : "hours"} ago</>;
  return <>Updated at {time} WAT</>;
}
