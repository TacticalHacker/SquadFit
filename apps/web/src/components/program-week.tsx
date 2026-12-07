import Link from "next/link";
import type { ProgramYou } from "@calci/shared";
import { HINT_COPY, PROGRAM_COPY, goalProgressLine, liftsImprovedLine, proteinDaysLine, weekLine, weightChangeLine } from "@/lib/plain";
import { cardClass, linkClass } from "./form-bits";

/**
 * Feature 027 (US3, FR-016–FR-018): weekly summaries built from the week's logs, nothing to fill in. Hints are private
 * and gentle; a lose-weight goal with no weigh-ins gets one nudge, never a warning.
 */
export function ProgramWeeks({ you }: { you: ProgramYou }) {
  const gp = you.goalProgress;
  if (you.weeks.length === 0 && !gp) return null;
  return (
    <section aria-labelledby="program-weeks" className="flex flex-col gap-2">
      <h2 id="program-weeks" className="text-xl font-semibold">
        {PROGRAM_COPY.weeks}
      </h2>
      {gp ? (
        <p className="text-sm text-ink-2">
          {goalProgressLine(gp.changeKg, gp.kg)}
          {gp.changeKg === null ? (
            <>
              {" · "}
              <Link href="/squad/weight" className={linkClass}>
                {PROGRAM_COPY.weighInNudge}
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {[...you.weeks].reverse().map((w) => {
          const extras = [liftsImprovedLine(w.liftsImproved), proteinDaysLine(w.proteinDays), weightChangeLine(w.weightChangeKg)].filter((s): s is string => s !== null);
          return (
            <li key={w.week} className={`${cardClass} flex flex-col gap-1 p-3`}>
              <p className="font-medium tabular-nums">{weekLine(w)}</p>
              {extras.length ? <p className="text-sm text-muted">{extras.join(" · ")}</p> : null}
              {w.hint ? <p className="text-sm text-ink-2">{HINT_COPY[w.hint]}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
