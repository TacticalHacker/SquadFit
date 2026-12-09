import { addDays, dateRange, localDate } from "./day";
import { isProteinHit, type ProteinDay } from "./nutrition-share";
import { zonedInstant } from "./raid";
import { isWorkoutEntry, streakFigures, type SquadEntry, type SquadStats, type WeekRecord, liftList } from "./squad";
import { weekStart } from "./week";

/**
 * Feature 026 (weekly squad league). Pure rules; see specs/026-weekly-squad-league/research.md and data-model.md.
 * Points come from stored week facts through `scoreWeek` only, never from kg, volume, calories or body weight.
 */

export const POINT_TYPES = ["workout_day", "target", "extra_day", "pr", "steps_day", "protein_day", "streak_bonus"] as const;
export type PointType = (typeof POINT_TYPES)[number];
export const POINTS: Record<PointType, number> = { workout_day: 10, target: 25, extra_day: 5, pr: 15, steps_day: 5, protein_day: 5, streak_bonus: 10 };
export const PR_DAY_CAP = 3;
export const PR_WEEK_CAP = 6;
export const EXTRA_DAY_CAP = 2;
export const STREAK_BONUS_MIN = 14;
export const LEAGUE_STEPS = 8000;
/** A PR earns points only when the exercise has at least this many earlier sessions (clarification 2026-12-05). */
export const MIN_PR_SESSIONS = 3;
/** The board header switches to a minutes countdown this long before the close. */
export const COUNTDOWN_MS = 6 * 3_600_000;

export const TITLE_IDS = ["consistent", "ironStreak", "prMachine", "biggestLeap", "stepLord", "proteinPro", "leagueChamp"] as const;
export type TitleId = (typeof TITLE_IDS)[number];

export interface WeekFacts {
  target: number;
  streakAtStart: number;
  workoutDays: string[];
  prs: { date: string; exerciseId: string }[];
  stepsDays: string[];
  proteinDays: string[];
}

export interface PointEvent {
  type: PointType;
  date: string;
  points: number;
  sourceId?: string;
}

const uniqSorted = (xs: readonly string[]) => [...new Set(xs)].sort();

/** Every point event of one week, caps applied (spec Scoring table). */
export function scoreWeek(f: WeekFacts): { events: PointEvent[]; total: number } {
  const events: PointEvent[] = [];
  const days = uniqSorted(f.workoutDays);
  days.forEach((date, i) => {
    events.push({ type: "workout_day", date, points: POINTS.workout_day });
    const n = i + 1;
    if (n === f.target) events.push({ type: "target", date, points: POINTS.target });
    if (n > f.target && n <= f.target + EXTRA_DAY_CAP) events.push({ type: "extra_day", date, points: POINTS.extra_day });
  });
  // Research R7: the bonus comes with the week's first workout day, so nobody scores without training.
  if (days.length > 0 && f.streakAtStart >= STREAK_BONUS_MIN) events.push({ type: "streak_bonus", date: days[0]!, points: POINTS.streak_bonus });

  const prs = [...f.prs].sort((a, b) => a.date.localeCompare(b.date) || a.exerciseId.localeCompare(b.exerciseId));
  const perDay = new Map<string, number>();
  let week = 0;
  for (const p of prs) {
    const n = perDay.get(p.date) ?? 0;
    if (n >= PR_DAY_CAP || week >= PR_WEEK_CAP) continue;
    perDay.set(p.date, n + 1);
    week++;
    events.push({ type: "pr", date: p.date, points: POINTS.pr, sourceId: p.exerciseId });
  }
  for (const date of uniqSorted(f.stepsDays)) events.push({ type: "steps_day", date, points: POINTS.steps_day });
  for (const date of uniqSorted(f.proteinDays)) events.push({ type: "protein_day", date, points: POINTS.protein_day });
  return { events, total: events.reduce((t, e) => t + e.points, 0) };
}

/**
 * The week's points as they stood at 00:00 on `date` (squad date): only facts dated before it. The movement baseline,
 * derived from the facts so it never depends on when an item was first written (research R4).
 */
export function pointsBefore(f: WeekFacts, date: string): number {
  const before = (d: string) => d < date;
  return scoreWeek({
    ...f,
    workoutDays: f.workoutDays.filter(before),
    prs: f.prs.filter((p) => before(p.date)),
    stepsDays: f.stepsDays.filter(before),
    proteinDays: f.proteinDays.filter(before),
  }).total;
}

/** "4 days 40 · target 25 · 3 PRs 45": counts and points per type, in table order, zero types left out. */
export function breakdownOf(events: readonly PointEvent[]): { type: PointType; count: number; points: number }[] {
  return POINT_TYPES.flatMap((type) => {
    const of = events.filter((e) => e.type === type);
    return of.length ? [{ type, count: of.length, points: of.reduce((t, e) => t + e.points, 0) }] : [];
  });
}

export const weekDates = (ws: string) => dateRange(ws, addDays(ws, 6));

/** The streak in workout days as it stood when the week starting `ws` began (feature 024 rules). */
export function streakAtWeekStart(weeks: Record<string, WeekRecord>, ws: string, target: number): number {
  const before = Object.fromEntries(Object.entries(weeks).filter(([w]) => w < ws));
  return streakFigures(before, ws, target).currentDays;
}

/**
 * The facts of one week for one member. `steps` / `protein` are null when the member doesn't share them (FR-006), so
 * they earn nothing. PRs are feature 019 PR days whose exercise had at least MIN_PR_SESSIONS earlier sessions.
 */
export function weekFactsFor(input: {
  weekStart: string;
  target: number;
  entries: readonly SquadEntry[];
  stats: SquadStats | null;
  steps: ReadonlyMap<string, number> | null;
  protein: { byDay: ReadonlyMap<string, ProteinDay>; target: number } | null;
}): WeekFacts {
  const dates = new Set(weekDates(input.weekStart));
  const workoutDays = uniqSorted(input.entries.filter((e) => dates.has(e.date) && isWorkoutEntry(e)).map((e) => e.date));
  // Feature 029: a new equipment/arm combination needs its own sessions; one PR per exercise per day still holds.
  const prs = [
    ...new Map(
      liftList(input.stats).flatMap((lift) =>
        lift.prDays
          .filter((p) => dates.has(p.date) && (p.sessionsBefore ?? 0) >= MIN_PR_SESSIONS)
          .map((p) => [`${p.date}|${lift.exerciseId}`, { date: p.date, exerciseId: lift.exerciseId }] as const),
      ),
    ).values(),
  ];
  const stepsDays = input.steps ? [...dates].filter((d) => (input.steps!.get(d) ?? 0) >= LEAGUE_STEPS) : [];
  const proteinDays = input.protein ? [...dates].filter((d) => isProteinHit(input.protein!.byDay.get(d), input.protein!.target)) : [];
  return {
    target: input.target,
    streakAtStart: streakAtWeekStart(input.stats?.weeks ?? {}, input.weekStart, input.target),
    workoutDays,
    prs,
    stepsDays,
    proteinDays,
  };
}

// ---------------------------------------------------------------- the squad clock

export interface LeagueClock {
  /** Squad-local date now. */
  today: string;
  weekStart: string;
  weekEnd: string;
  /** Next Monday 00:00 in the squad timezone. */
  endsAt: string;
  month: string;
}

export function leagueClock(now: Date, timezone: string): LeagueClock {
  const today = localDate(now, timezone);
  const ws = weekStart(today);
  return { today, weekStart: ws, weekEnd: addDays(ws, 6), endsAt: zonedInstant(addDays(ws, 7), "00:00", timezone), month: today.slice(0, 7) };
}

export const previousMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
export const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
/** Week starts whose week has at least one day in `month`. */
export function monthWeekStarts(month: string): string[] {
  const out: string[] = [];
  for (let ws = weekStart(`${month}-01`); ws <= monthEnd(month); ws = addDays(ws, 7)) out.push(ws);
  return out;
}

// ---------------------------------------------------------------- ranking

export interface LeagueStanding {
  userId: string;
  points: number;
  /** When the total last changed: earlier first within a tie (FR-011). */
  reachedAt: string;
  /** Points at 00:00 today (squad date), from `pointsBefore`; the movement baseline. */
  startPoints: number;
}

/**
 * Competition ranking on points among members with points; 0-point members are "not started" (FR-010). Movement =
 * rank at 00:00 today − rank now (positive = up); null without a baseline (first day of the week, or unranked then).
 */
export function rankLeague(rows: readonly LeagueStanding[], hasBaseline: boolean) {
  const order = (key: (r: LeagueStanding) => number, list: readonly LeagueStanding[]) => {
    const sorted = list.filter((r) => key(r) > 0).sort((a, b) => key(b) - key(a) || a.reachedAt.localeCompare(b.reachedAt) || a.userId.localeCompare(b.userId));
    const ranks = new Map<string, number>();
    sorted.forEach((r, i) => ranks.set(r.userId, i > 0 && key(sorted[i - 1]!) === key(r) ? ranks.get(sorted[i - 1]!.userId)! : i + 1));
    return { sorted, ranks };
  };
  const now = order((r) => r.points, rows);
  const start = order((r) => r.startPoints, rows);
  return {
    ranked: now.sorted.map((r) => {
      const was = start.ranks.get(r.userId);
      const rank = now.ranks.get(r.userId)!;
      return { ...r, rank, movement: hasBaseline && was !== undefined ? was - rank : null };
    }),
    notStarted: rows.filter((r) => r.points <= 0).map((r) => r.userId),
  };
}

// ---------------------------------------------------------------- rival path

export type PathStep = { type: "workout_day" | "pr" | "steps_day" | "protein_day"; count: number; points: number };

/**
 * FR-019: the fewest actions still available this week (today included only for what it hasn't earned yet) whose
 * points pass the rival (gap + 1), preferring workouts, then PRs, steps and protein. Workouts include the target,
 * extra-day and streak bonus they would trigger; PRs fit only on trained days. null = out of reach this week.
 */
export function rivalPath(input: { facts: WeekFacts; weekStart: string; today: string; gap: number; canSteps: boolean; canProtein: boolean }): PathStep[] | null {
  const { facts: f, today } = input;
  const need = input.gap + 1;
  const left = weekDates(input.weekStart).filter((d) => d >= today);
  if (left.length === 0) return null;
  const done = new Set(f.workoutDays);
  const W = left.filter((d) => !done.has(d)).length;
  const scored = scoreWeek(f).events.filter((e) => e.type === "pr");
  const todayPrs = scored.filter((e) => e.date === today).length;
  // A PR needs a session that day: today if already trained, otherwise one of the new workout days.
  const prRoom = (w: number) => Math.max(0, Math.min(PR_WEEK_CAP - scored.length, (done.has(today) ? PR_DAY_CAP - todayPrs : 0) + PR_DAY_CAP * w));
  const S = input.canSteps ? left.filter((d) => !f.stepsDays.includes(d)).length : 0;
  const Q = input.canProtein ? left.filter((d) => !f.proteinDays.includes(d)).length : 0;

  const n0 = new Set(f.workoutDays).size;
  const workoutPoints = (w: number) => {
    let pts = 0;
    for (let k = 1; k <= w; k++) {
      const n = n0 + k;
      pts += POINTS.workout_day + (n === f.target ? POINTS.target : 0) + (n > f.target && n <= f.target + EXTRA_DAY_CAP ? POINTS.extra_day : 0);
    }
    if (w > 0 && n0 === 0 && f.streakAtStart >= STREAK_BONUS_MIN) pts += POINTS.streak_bonus;
    return pts;
  };

  let best: [number, number, number, number] | null = null;
  const better = (a: [number, number, number, number], b: [number, number, number, number]) => {
    const sa = a[0] + a[1] + a[2] + a[3];
    const sb = b[0] + b[1] + b[2] + b[3];
    if (sa !== sb) return sa < sb;
    for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
    return false;
  };
  for (let w = 0; w <= W; w++)
    for (let p = 0; p <= prRoom(w); p++)
      for (let s = 0; s <= S; s++)
        for (let q = 0; q <= Q; q++) {
          if (workoutPoints(w) + p * POINTS.pr + s * POINTS.steps_day + q * POINTS.protein_day < need) continue;
          const c: [number, number, number, number] = [w, p, s, q];
          if (!best || better(c, best)) best = c;
        }
  if (!best) return null;
  const [w, p, s, q] = best;
  const steps: PathStep[] = [];
  if (w) steps.push({ type: "workout_day", count: w, points: workoutPoints(w) });
  if (p) steps.push({ type: "pr", count: p, points: p * POINTS.pr });
  if (s) steps.push({ type: "steps_day", count: s, points: s * POINTS.steps_day });
  if (q) steps.push({ type: "protein_day", count: q, points: q * POINTS.protein_day });
  return steps;
}

// ---------------------------------------------------------------- titles

/** Counts of one member's facts that fall in `month` (Most Consistent, PR Machine, Step Lord, Protein Pro). */
export function monthCounts(weeks: readonly WeekFacts[], month: string) {
  const inMonth = (d: string) => d.startsWith(month);
  const count = (pick: (f: WeekFacts) => readonly string[]) => new Set(weeks.flatMap((f) => pick(f).filter(inMonth))).size;
  return {
    consistent: count((f) => f.workoutDays),
    prMachine: weeks.flatMap((f) => f.prs.filter((p) => inMonth(p.date))).length,
    stepLord: count((f) => f.stepsDays),
    proteinPro: count((f) => f.proteinDays),
  };
}

/** One title's leader and runner-up; null when fewer than 2 members qualify (value > 0, FR-028). */
export function titleStandings<T extends { userId: string; name: string; value: number }>(cands: readonly T[]): { leader: T; runnerUp: T } | null {
  const q = cands.filter((c) => c.value > 0).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return q.length >= 2 ? { leader: q[0]!, runnerUp: q[1]! } : null;
}
