import { addDays, buildDayView, weekStart, type DayView } from "@calci/shared";
import type { DayContext } from "./day-context";
import type { Deps } from "./deps";

/** One day's view for a user: own workouts, that day's entries and (feature 041) the week's intensity minutes. */
export async function loadDayView(userId: string, ctx: DayContext, date: string, deps: Deps): Promise<DayView> {
  const monday = weekStart(date);
  const [customWorkouts, weekEntries] = await Promise.all([
    deps.workouts.listCustomWorkouts(userId),
    deps.workouts.listEntriesInRange(userId, monday, addDays(monday, 6)),
  ]);
  const entries = weekEntries.filter((e) => e.date === date);
  return buildDayView({ date, today: ctx.today, timezone: ctx.timezone, customWorkouts, entries, weekEntries });
}
