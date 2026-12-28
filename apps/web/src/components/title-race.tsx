import Link from "next/link";
import type { LeagueResponse } from "@calci/shared";
import { LEAGUE_COPY, TITLE_NAME, monthName, titleValue } from "@/lib/plain";
import { cardClass, linkClass } from "./form-bits";

/** Feature 026 (FR-027, FR-028): each title's leader and the runner-up. Titles with fewer than 2 qualifiers never arrive. */
export function TitleRace({ data }: { data: LeagueResponse }) {
  const name = (m: { displayName: string; isYou: boolean }) => (m.isYou ? "You" : m.displayName);
  return (
    <section aria-labelledby="titles-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="titles-heading" className="font-display text-2xl font-bold">
          {LEAGUE_COPY.titleRace}
        </h2>
        <span className="text-sm text-muted">{monthName(data.month)}</span>
      </div>
      {data.titleRace.length > 0 ? (
        <ul className={`${cardClass} divide-y divide-line`}>
          {data.titleRace.map((t) => (
            <li key={t.title} className="flex min-h-11 flex-wrap items-baseline gap-x-2 px-3 py-2 text-sm">
              <span className="font-semibold text-ink">{TITLE_NAME[t.title]}</span>
              <span className="text-muted">·</span>
              <span className="text-ink">
                {name(t.leader.member)} <span className="font-semibold tabular-nums">{titleValue(t.title, t.leader.value)}</span>
              </span>
              <span className="text-muted">·</span>
              <span className="text-muted">
                {name(t.runnerUp.member)} <span className="tabular-nums">{titleValue(t.title, t.runnerUp.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No title races yet this month.</p>
      )}
      <Link href="/squad/records" className={`${linkClass} inline-flex min-h-11 items-center self-start text-sm`}>
        {LEAGUE_COPY.records}
      </Link>
    </section>
  );
}
