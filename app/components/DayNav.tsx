import Link from "next/link";
import { shortDay } from "@/lib/rates/day";

/**
 * The day before and after, as on Pick-phone. On the live page the next day shows greyed out until it
 * has a page: tomorrow until midnight, then the day just begun until its first rate.
 */
export function DayNav({
  prev,
  next,
  upcoming,
}: {
  prev: string | null;
  next: string | null;
  upcoming: { iso: string; begun: boolean } | null;
}) {
  if (!prev && !next && !upcoming) return null;
  return (
    <nav className="daynav" aria-label="Other days">
      {prev && (
        <Link className="pill btn-line" href={`/d/${prev}`}>
          {`← ${shortDay(prev)}`}
        </Link>
      )}
      {next && (
        <Link className="pill btn-line" href={`/d/${next}`}>
          {`${shortDay(next)} →`}
        </Link>
      )}
      {upcoming && (
        <span
          className="pill pill-off"
          aria-disabled="true"
          title={upcoming.begun ? "Today’s page appears with its first rate" : "Tomorrow’s page appears at midnight"}
        >
          {shortDay(upcoming.iso)}
        </span>
      )}
    </nav>
  );
}
