import Link from "next/link";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { addDays, type Streak } from "@calci/shared";
import { moreBySunday, streakEnded, weekDaysLine, weightDayLabel } from "@/lib/plain";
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
  const at = new Date(`${date}T00:00:00Z`);
  // Feature 045 (mockup): a small date line over a big condensed heading ("Today", "Yesterday", "Saturday").
  const eyebrow = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(at);
  const heading = weightDayLabel(date, today, addDays(today, -1));
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <div className="-ml-3 flex items-center">
          <Link href={href(addDays(date, -1))} className={arrow} aria-label="Previous day">
            <ChevronLeft aria-hidden size={18} strokeWidth={1.75} />
          </Link>
          <p className="truncate text-[0.8125rem] font-semibold tracking-wider text-muted uppercase">{eyebrow}</p>
          {isToday ? null : (
            <Link href={href(addDays(date, 1))} className={arrow} aria-label="Next day">
              <ChevronRight aria-hidden size={18} strokeWidth={1.75} />
            </Link>
          )}
        </div>
        <h1 className="-mt-1 truncate font-display text-[2.625rem] leading-none font-extrabold uppercase">{heading}</h1>
        {isToday ? null : (
          <Link href={basePath} className={`text-xs ${linkClass}`}>
            Back to today
          </Link>
        )}
      </div>
      <div className="pt-2">
        <StreakPill streak={streak ?? null} />
      </div>
    </div>
  );
}

/**
 * Feature 045 (mockup): a 44 px ember pill with the streak's day count in the condensed face ("🔥 12 days"); copper
 * when the week is at risk; neutral "Ended at 8 days" until the next log. This week's progress moved to the line over
 * the day strip (`weekLine`). Feature 024: the streak counts workout days.
 */
function StreakPill({ streak }: { streak: Streak | null }) {
  // null = the API sent no streak (not deployed yet, or no profile): unknown, so claim nothing.
  if (!streak) return null;
  const alive = streak.currentDays > 0;
  const tone = streak.atRisk ? "bg-warning/10 text-warning" : alive ? "bg-ember-soft text-ember" : "bg-surface-1 text-muted";
  return (
    <p
      className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 ${tone}`}
      title={`Workout days in a row of weeks with at least ${streak.target} workout days. This week: ${streak.weekDays} of ${streak.target}.`}
    >
      <Flame aria-hidden size={20} strokeWidth={2} />
      {alive ? (
        <>
          <span className="num text-2xl leading-none font-extrabold">{streak.currentDays}</span>
          <span className="text-xs font-semibold">{streak.currentDays === 1 ? "day" : "days"}</span>
        </>
      ) : (
        <span className="text-xs font-semibold">{streak.endedAtDays ? streakEnded(streak.endedAtDays) : "No streak yet"}</span>
      )}
    </p>
  );
}

/** Feature 045: the right end of the line over the day strip: "2 of 4 days this week", or copper "2 more by Sunday". */
export function weekLine(streak: Streak | null | undefined): { text: string; atRisk: boolean } | null {
  if (!streak) return null;
  const needed = Math.max(0, streak.target - streak.weekDays);
  return streak.atRisk ? { text: moreBySunday(needed), atRisk: true } : { text: weekDaysLine(streak.weekDays, streak.target), atRisk: false };
}
