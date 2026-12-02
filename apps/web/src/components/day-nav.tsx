import Link from "next/link";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { addDays, type Streak } from "@calci/shared";
import { moreBySun, streakDaysValue, streakEnded, weekFraction } from "@/lib/plain";
import { linkClass } from "./form-bits";

/** Borderless 44 px chevron; tint only on hover/press. */
const arrow =
  "grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md text-ink transition-colors duration-150 hover:bg-press active:bg-press active:duration-0";

export function DayNav({
  date,
  today,
  basePath,
  streak,
}: {
  date: string;
  today: string;
  basePath: string;
  /** Feature 024: the streak in workout days and this week's progress. The pill is always shown. */
  streak?: Streak | null;
}) {
  const isToday = date === today;
  const label = new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);
  return (
    <div className="flex items-center gap-2">
      <Link href={href(addDays(date, -1))} className={`-ml-3 ${arrow}`} aria-label="Previous day">
        <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold sm:text-2xl">{label}</h1>
        {isToday ? null : (
          <Link href={basePath} className={`text-xs ${linkClass}`}>
            Back to today
          </Link>
        )}
      </div>
      {isToday ? null : (
        <Link href={href(addDays(date, 1))} className={arrow} aria-label="Next day">
          <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
        </Link>
      )}
      <StreakPill streak={streak ?? null} />
    </div>
  );
}

/**
 * "9-day streak · 2/4" (below 360 px: "9d · 2/4"); copper "9 days · 2 more by Sun" when at risk;
 * "Streak ended at 8 days" until the next log. Borderless, surface-1 fill.
 */
function StreakPill({ streak }: { streak: Streak | null }) {
  // null = the API sent no streak (not deployed yet, or no profile): unknown, so claim nothing.
  if (!streak) return null;
  const alive = streak.currentDays > 0;
  const needed = Math.max(0, streak.target - streak.weekDays);
  const tone = streak.atRisk ? "bg-warning/10 text-warning" : alive ? "bg-surface-1 text-ink" : "bg-surface-1 text-muted";
  const week = streak.atRisk ? moreBySun(needed) : weekFraction(streak.weekDays, streak.target);
  return (
    <p
      className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums sm:text-sm ${tone}`}
      title={`Workout days in a row of weeks with at least ${streak.target} workout days. This week: ${streak.weekDays} of ${streak.target}.`}
    >
      <Flame aria-hidden size={16} strokeWidth={1.75} className={streak.atRisk ? "" : alive ? "text-accent" : ""} />
      {alive ? (
        streak.atRisk ? (
          <span>{streakDaysValue(streak.currentDays)}</span>
        ) : (
          <>
            <span className="min-[360px]:hidden">{streak.currentDays}d</span>
            <span className="max-[359px]:hidden">{streak.currentDays}-day streak</span>
          </>
        )
      ) : (
        <span>{streak.endedAtDays ? streakEnded(streak.endedAtDays) : "No streak yet"}</span>
      )}
      <span className={streak.atRisk ? "" : "text-muted"}>· {week}</span>
    </p>
  );
}
