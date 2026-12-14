import Link from "next/link";
import { shortDay } from "@/lib/rates/day";

/** The day before and after, as on Pick-phone. Tomorrow shows greyed out until it has a page. */
export function DayNav({ prev, next, tomorrow }: { prev: string | null; next: string | null; tomorrow: string | null }) {
  if (!prev && !next && !tomorrow) return null;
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
      {tomorrow && (
        <span className="pill pill-off" aria-disabled="true" title="Tomorrow’s page appears at midnight">
          {shortDay(tomorrow)}
        </span>
      )}
    </nav>
  );
}
