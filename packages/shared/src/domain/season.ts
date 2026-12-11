import { daysBetween } from "./day";

/**
 * Feature 032: the December / New Year season, from the member's own local date.
 * Christmas phase 1–26 Dec, New Year phase 27 Dec – 1 Jan, off the rest of the year.
 */
export type SeasonPhase = "christmas" | "new_year";

export type SeasonGreeting =
  | { kind: "christmas" }
  | { kind: "year_end"; year: number }
  | { kind: "new_year"; year: number }
  | { kind: "countdown"; year: number; daysLeft: number };

export type Season = { phase: SeasonPhase | null; greeting: SeasonGreeting | null };

/** `date` is a member-local YYYY-MM-DD; it is read as text, never as a Date in the runtime's zone. */
export function seasonFor(date: string): Season {
  const year = Number(date.slice(0, 4));
  const monthDay = date.slice(5);
  if (monthDay === "01-01") return { phase: "new_year", greeting: { kind: "new_year", year } };
  if (!monthDay.startsWith("12-")) return { phase: null, greeting: null };

  const phase: SeasonPhase = monthDay >= "12-27" ? "new_year" : "christmas";
  if (monthDay === "12-24" || monthDay === "12-25") return { phase, greeting: { kind: "christmas" } };
  if (monthDay === "12-31") return { phase, greeting: { kind: "year_end", year } };
  return { phase, greeting: { kind: "countdown", year, daysLeft: daysBetween(date, `${year}-12-31`) } };
}
