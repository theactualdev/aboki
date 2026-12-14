const TZ = "Africa/Lagos";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type WatParts = {
  day: number;
  weekday: string;
  month: string;
  year: number;
  time: string;
  isoDate: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A timestamp as Lagos (WAT) calendar parts. */
export function watParts(ts: number): WatParts {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  const day = Number(p.day);
  const year = Number(p.year);
  const m = MONTHS.indexOf(p.month) + 1;
  return {
    day,
    weekday: p.weekday,
    month: p.month,
    year,
    time: `${p.hour}:${p.minute}`,
    isoDate: `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

const grouped = (n: number, dp: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });

export const naira = (n: number, dp = 2) => `₦${grouped(n, dp)}`;
export const usd = (n: number, dp = 2) => `$${grouped(n, dp)}`;
export const pct = (n: number, dp = 2) => `${n.toFixed(dp)}%`;

const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

/** "since 06:40", "since 22:30 yesterday", or "since Sat 12 Dec, 22:30", all in WAT. */
export function sinceLabel(compareTs: number, latestTs: number): string {
  const a = watParts(compareTs);
  const b = watParts(latestTs);
  const days = dayNumber(b.isoDate) - dayNumber(a.isoDate);
  if (days === 0) return `since ${a.time}`;
  if (days === 1) return `since ${a.time} yesterday`;
  return `since ${a.weekday.slice(0, 3)} ${a.day} ${a.month.slice(0, 3)}, ${a.time}`;
}

/** "Up 0.19 points since …" from a change in percentage points. */
export function changeLabel(points: number, since: string): string {
  const r = Math.round(points * 100) / 100;
  if (r === 0) return `No change ${since}`;
  return `${r > 0 ? "Up" : "Down"} ${Math.abs(r).toFixed(2)} points ${since}`;
}

/** 18.39e12 → "18.4 trillion", 8.46e9 → "8.46 billion", 47_612 → "47.6k", 508.4 → "508". */
export function bigAmount(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)} trillion`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return `${Math.round(n)}`;
}
