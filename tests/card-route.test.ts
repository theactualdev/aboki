import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DayResult } from "../lib/rates/load";

const loadDay = vi.fn<(iso: string) => Promise<DayResult>>();
vi.mock("@/lib/rates/load", () => ({ loadDay: (iso: string) => loadDay(iso) }));

const { GET } = await import("../app/d/[date]/card.png/route");
const get = (date: string) =>
  GET(new Request(`http://localhost/d/${date}/card.png`), { params: Promise.resolve({ date }) });

const latest = { ts: Date.UTC(2026, 11, 14, 7, 25), street: 1495.05, official: 1375.06, premium: 8.726 };

beforeEach(() => loadDay.mockReset());

describe("GET /d/[date]/card.png", () => {
  it("answers 404 for a day with no rates", async () => {
    loadDay.mockResolvedValue({ kind: "missing" });
    const res = await get("2026-12-12");
    expect(res.status).toBe(404);
  });

  it("answers 503, not to be stored, when the rate store didn't answer", async () => {
    loadDay.mockResolvedValue({ kind: "unavailable" });
    const res = await get("2026-12-14");
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("draws the card for a day with rates", async () => {
    loadDay.mockResolvedValue({
      kind: "day",
      day: { iso: "2026-12-14", today: "2026-12-14", isToday: true, rates: { points: [latest], latest, compare: null }, prev: null, next: null },
    });
    const res = await get("2026-12-14");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
  });
});
