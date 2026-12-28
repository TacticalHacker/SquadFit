import Link from "next/link";
import { goalProgress, type SummaryRangeResponse } from "@calci/shared";

export function DayStrip({
  days,
  current,
  today,
  basePath = "/workouts",
}: {
  days: SummaryRangeResponse["days"];
  current: string;
  today: string;
  basePath?: string;
}) {
  const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
  const dayNum = new Intl.DateTimeFormat("en", { day: "numeric", timeZone: "UTC" });
  return (
    <nav aria-label="Last 7 days">
      <ul className="grid grid-cols-7 text-center">
        {days.map((d) => {
          const goal = goalProgress(d.totalMinutes).met;
          const active = d.totalMinutes > 0;
          const isCurrent = d.date === current;
          const isToday = d.date === today;
          const at = new Date(`${d.date}T00:00:00Z`);
          return (
            <li key={d.date}>
              <Link
                href={isToday ? basePath : `${basePath}?date=${d.date}`}
                {...(isCurrent ? { "aria-current": "date" as const } : {})}
                aria-label={`${weekday.format(at)} ${dayNum.format(at)}: ${d.totalMinutes} minutes${goal ? ", goal met" : ""}`}
                className={`mx-auto flex min-h-14 max-w-12 flex-col items-center justify-center gap-1 rounded-lg py-1.5 transition-colors duration-150 active:duration-0 ${
                  isCurrent ? "bg-surface-1 text-accent" : "text-ink hover:bg-press active:bg-press"
                }`}
              >
                <span className="text-[0.6875rem] uppercase tracking-[0.06em] text-muted">{weekday.format(at)}</span>
                <span
                  className={`num text-xl ${
                    isToday && !isCurrent ? "underline decoration-accent-fill decoration-2 underline-offset-4" : ""
                  }`}
                >
                  {dayNum.format(at)}
                </span>
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${
                    // Feature 045: a goal-met day is ember (it counts toward the streak); the selected day keeps the lime dot.
                    isCurrent && active ? "bg-accent-fill" : goal ? "bg-ember-fill" : active ? "bg-faint" : "border border-line-strong"
                  }`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
