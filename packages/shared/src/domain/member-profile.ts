import { addDays } from "./day";
import { setVolumeTenths, variantFields, type SetEquipment } from "./equipment";
import type { GymSet } from "./gym";
import type { StoredEntry } from "./day-view";
import { isWorkingSet, isWorkoutEntry, type PrDay } from "./squad";
import { weekStart } from "./week";

/** Feature 011: profile day cards, timeline paging and the heatmap. Pure; see specs/011-squad-profiles-nutrition. */

export interface ProfileEntry extends StoredEntry {
  date: string;
}

export interface SetRow {
  weightKg: number;
  reps: number;
  completed: boolean;
  equipment?: SetEquipment;
  oneArm?: boolean;
}
export interface ExerciseSummary {
  exerciseId: string;
  exerciseName: string;
  kind: "strength" | "cardio";
  minutes: number;
  volumeKg: number;
  topSet: { weightKg: number; reps: number; equipment?: SetEquipment; oneArm?: boolean } | null;
  /** Most reps of a ticked 0 kg set, only when there is no `topSet` (bodyweight moves). */
  bestReps?: number;
  sets?: SetRow[];
}
export type Session =
  | { kind: "gym"; exercises: ExerciseSummary[]; minutes: number; volumeKg: number }
  | { kind: "activity"; name: string; minutes: number };

export interface PrBadge {
  exerciseName: string;
  weightKg: number;
  reps: number;
  e1rm: number | null;
  equipment?: SetEquipment;
  oneArm?: boolean;
}
export interface DayCardData {
  date: string;
  sessions: Session[];
  volumeKg: number;
  durationMin: number;
  topSet: { exerciseName: string; weightKg: number; reps: number; equipment?: SetEquipment; oneArm?: boolean } | null;
  prBadges: PrBadge[];
  /** Latest `updatedAt` of the day's entries; orders "Today's workouts". Not sent to clients. */
  updatedAt: string;
}

const tenths = (n: number) => Math.round(n * 10);
const setsOf = (e: StoredEntry): GymSet[] => e.sets ?? [];

function summarize(e: ProfileEntry, withSets: boolean): ExerciseSummary {
  const kind = e.exerciseKind === "cardio" ? "cardio" : "strength";
  const working = kind === "strength" ? setsOf(e).filter(isWorkingSet) : [];
  const top = working.length
    ? working.reduce((a, b) => (b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps) ? b : a))
    : null;
  const bodyweightReps =
    kind === "strength" && !top ? Math.max(0, ...setsOf(e).filter((s) => s.completed).map((s) => s.reps)) : 0;
  return {
    exerciseId: e.workoutId,
    exerciseName: e.name,
    kind,
    minutes: e.minutes,
    volumeKg: working.reduce((t, s) => t + setVolumeTenths(s), 0) / 10,
    topSet: top ? { weightKg: top.weightKg, reps: top.reps, ...variantFields(top) } : null,
    ...(bodyweightReps > 0 ? { bestReps: bodyweightReps } : {}),
    ...(withSets && kind === "strength" ? { sets: setsOf(e).map((s) => ({ weightKg: s.weightKg, reps: s.reps, completed: s.completed, ...variantFields(s) })) } : {}),
  };
}

/**
 * One day's card from that day's entries, or null when none of them counts as a workout (feature 010 FR-007).
 * Sessions: the gym session first (all gym exercises), then each activity by name. `prs` are the member's PR days by
 * exercise id, so a day shows a badge for each PR achieved on it.
 */
export function buildDayCard(
  date: string,
  entries: readonly ProfileEntry[],
  prs: Readonly<Record<string, readonly PrDay[]>>,
  opts: { withSets?: boolean } = {},
): DayCardData | null {
  const counted = entries.filter((e) => e.date === date && isWorkoutEntry(e));
  if (counted.length === 0) return null;
  const withSets = opts.withSets ?? false;
  const gym = counted.filter((e) => e.kind === "gym").map((e) => summarize(e, withSets)).sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
  const activities = counted.filter((e) => e.kind !== "gym").sort((a, b) => a.name.localeCompare(b.name));

  const sessions: Session[] = [];
  if (gym.length) {
    sessions.push({
      kind: "gym",
      exercises: gym,
      minutes: gym.reduce((t, g) => t + g.minutes, 0),
      volumeKg: gym.reduce((t, g) => t + tenths(g.volumeKg), 0) / 10,
    });
  }
  for (const a of activities) sessions.push({ kind: "activity", name: a.name, minutes: a.minutes });

  let top: DayCardData["topSet"] = null;
  for (const g of gym) {
    if (g.topSet && (top === null || g.topSet.weightKg > top.weightKg || (g.topSet.weightKg === top.weightKg && g.topSet.reps > top.reps))) {
      top = { exerciseName: g.exerciseName, ...g.topSet };
    }
  }
  const prBadges: PrBadge[] = [];
  for (const g of gym) for (const pr of prs[g.exerciseId] ?? []) if (pr.date === date) prBadges.push({ exerciseName: g.exerciseName, weightKg: pr.weightKg, reps: pr.reps, e1rm: pr.e1rm, ...variantFields(pr) });

  return {
    date,
    sessions,
    volumeKg: gym.reduce((t, g) => t + tenths(g.volumeKg), 0) / 10,
    durationMin: counted.reduce((t, e) => t + e.minutes, 0),
    topSet: top,
    prBadges,
    updatedAt: counted.reduce((m, e) => ((e.updatedAt ?? "") > m ? (e.updatedAt ?? "") : m), ""),
  };
}

/** Cards for every workout day in `entries`, newest first. */
export function buildDayCards(entries: readonly ProfileEntry[], prs: Readonly<Record<string, readonly PrDay[]>>): DayCardData[] {
  const dates = [...new Set(entries.map((e) => e.date))];
  return dates
    .map((d) => buildDayCard(d, entries, prs))
    .filter((c): c is DayCardData => c !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const TIMELINE_PAGE_DAYS = 10;

/**
 * One timeline page (research R3). `cards` must contain every workout day older than `cursor` that could belong to the
 * page plus at least one more if there is one. The cursor is the oldest date already returned (exclusive), so a day is
 * never split or repeated across pages.
 */
export function pageTimeline(cards: readonly DayCardData[], cursor: string | null, size = TIMELINE_PAGE_DAYS) {
  const older = cards.filter((c) => cursor === null || c.date < cursor).sort((a, b) => b.date.localeCompare(a.date));
  const page = older.slice(0, size);
  return { page, nextCursor: older.length > size ? page[page.length - 1]!.date : null };
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export const HEATMAP_WEEKS = 12;

export interface HeatCell {
  date: string;
  level: HeatLevel;
  minutes: number;
  /** Burned kcal of the day's workouts; only when the viewer may see the owner's nutrition. */
  kcal?: number;
}

/** Level of a day from its active minutes: 0 = no workout, then <20, 20-39, 40-59, 60+ minutes. */
export function heatLevel(trained: boolean, minutes: number): HeatLevel {
  if (!trained) return 0;
  return minutes < 20 ? 1 : minutes < 40 ? 2 : minutes < 60 ? 3 : 4;
}

/**
 * 12 Monday-aligned weeks up to `today` (research R5). Levels come from the day's active minutes (`heatLevel`), so a
 * long run and a long leg day weigh the same. `withKcal` adds each day's burned calories.
 */
export function heatmapCells(entries: readonly ProfileEntry[], today: string, opts: { withKcal?: boolean } = {}): HeatCell[] {
  const from = addDays(weekStart(today), -7 * (HEATMAP_WEEKS - 1));
  const days = new Map<string, { minutes: number; kcal: number }>();
  for (const e of entries) {
    if (e.date < from || e.date > today || !isWorkoutEntry(e)) continue;
    const d = days.get(e.date) ?? { minutes: 0, kcal: 0 };
    d.minutes += e.minutes;
    d.kcal += e.calories;
    days.set(e.date, d);
  }
  const cells: HeatCell[] = [];
  for (let date = from; date <= today; date = addDays(date, 1)) {
    const d = days.get(date);
    const minutes = Math.round(d?.minutes ?? 0);
    cells.push({ date, level: heatLevel(d !== undefined, minutes), minutes, ...(opts.withKcal ? { kcal: Math.round(d?.kcal ?? 0) } : {}) });
  }
  return cells;
}
