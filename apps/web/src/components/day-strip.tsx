import Link from "next/link";
import type { Streak, SummaryRangeResponse } from "@calci/shared";
import { weekLine } from "./day-nav";

/**
 * The last 7 days as tiles (feature 045, from the Workouts mockup): the weekday's letter and a dot. A day with any
 * workout is ember (it counts toward the streak), the day on screen has a lime outline, the rest stay plain. Over the
 * tiles: "Last 7 days" and this week's progress toward the weekly target.
 */
export function DayStrip({
  days,
  current,
  today,
  basePath = "/workouts",
  streak,
}: {
  days: SummaryRangeResponse["days"];
  current: string;
  today: string;
  basePath?: string;
  /** Feature 024: for "2 of 4 days this week" (left out when the API sent no streak). */
  streak?: Streak | null;
}) {
  const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
  const letter = new Intl.DateTimeFormat("en", { weekday: "narrow", timeZone: "UTC" });
  const dayNum = new Intl.DateTimeFormat("en", { day: "numeric", timeZone: "UTC" });
  const week = weekLine(streak);
  return (
    <nav aria-label="Last 7 days" className="flex flex-col gap-2">
      <div className="flex justify-between gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
        <span>Last 7 days</span>
        {week ? <span className={week.atRisk ? "text-warning" : ""}>{week.text}</span> : null}
      </div>
      <ul className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const active = d.totalMinutes > 0;
          const isCurrent = d.date === current;
          const isToday = d.date === today;
          const at = new Date(`${d.date}T00:00:00Z`);
          const tile = active ? "bg-ember-soft" : "bg-surface";
          const label = active ? "text-ember" : isCurrent || isToday ? "text-ink" : "text-muted";
          const dot = active ? "bg-ember-fill" : isCurrent ? "bg-accent" : "bg-line-strong";
          return (
            <li key={d.date}>
              <Link
                href={isToday ? basePath : `${basePath}?date=${d.date}`}
                {...(isCurrent ? { "aria-current": "date" as const } : {})}
                aria-label={`${weekday.format(at)} ${dayNum.format(at)}: ${d.totalMinutes} minutes`}
                title={`${weekday.format(at)} ${dayNum.format(at)}`}
                className={`flex h-13 flex-col items-center justify-center gap-1.5 rounded-lg border-2 transition-colors duration-150 active:bg-press active:duration-0 ${tile} ${
                  isCurrent ? "border-accent-fill" : "border-transparent"
                }`}
              >
                <span className={`text-xs font-bold ${label}`}>{letter.format(at)}</span>
                <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
