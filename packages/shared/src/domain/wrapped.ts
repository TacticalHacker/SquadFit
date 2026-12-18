import { addDays } from "./day";
import { weekStart } from "./week";

/**
 * SquadFit Wrapped 2026 (feature 038): the pure rules behind the year-end story (window, period, ghost race, roasts).
 * Dates are plain `YYYY-MM-DD` strings: the window is compared in the squad timezone, and weeks are each member's own
 * local Mon–Sun weeks, already so in their stats.
 */
export const WRAPPED_2026 = {
  year: 2026,
  /** A Sunday: the last days of December are not in it. */
  periodEnd: "2026-12-27",
  /** Guard against bad data: the Monday of the week holding 1 Jan 2026. */
  earliestStart: "2025-12-29",
  opensOn: "2026-12-30",
  closesOn: "2027-01-31",
} as const;

export const LANES_MAX = 8;
export const ROASTS_MAX = 3;

/** Whole days in the squad timezone. Only the opening date can be moved (dev stage, research R3). */
export function isWrappedOpen(squadToday: string, opensOn: string = WRAPPED_2026.opensOn): boolean {
  return opensOn <= squadToday && squadToday <= WRAPPED_2026.closesOn;
}

export interface WrappedPeriod {
  start: string;
  end: string;
  weeks: { start: string; end: string }[];
}

/**
 * Whole weeks from the Monday of the earliest first workout among the members visible on the leaderboard (a hidden
 * member's dates never move it), else of the caller's own, up to 27 Dec. Empty when nobody trained by then.
 */
export function wrappedPeriod(visibleFirstDates: readonly (string | null)[], callerFirstDate: string | null): WrappedPeriod {
  const end = WRAPPED_2026.periodEnd;
  const inPeriod = (d: string | null): d is string => d !== null && d <= end;
  const first = visibleFirstDates.filter(inPeriod).sort()[0] ?? (inPeriod(callerFirstDate) ? callerFirstDate : null);
  if (first === null) return { start: end, end, weeks: [] };

  const monday = weekStart(first);
  const start = monday < WRAPPED_2026.earliestStart ? WRAPPED_2026.earliestStart : monday;
  const weeks: WrappedPeriod["weeks"] = [];
  for (let s = start; s <= end; s = addDays(s, 7)) weeks.push({ start: s, end: addDays(s, 6) });
  return { start, end, weeks };
}
