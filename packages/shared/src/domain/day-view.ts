import { caloriesFor, summarize, type Summary } from "./calories";
import { INTENSITY_WEEK_GOAL, intensityMinutes, type ClassType, type Focus, type Intensity } from "./classes";
import { isEditableDay } from "./day";
import { isGymEntry, toGymEntryView, type ExerciseKind, type GymEntryView, type GymSet, type MuscleGroup } from "./gym";

export interface StoredCustomWorkout {
  workoutId: string;
  name: string;
  defaultMinutes: number;
  defaultCalories: number;
  /** Feature 041: set when this activity is a class (aerobics, Zumba, …); absent for any other activity. */
  classType?: ClassType | undefined;
}

/** A stored entry with its snapshot of the workout rate (FR-010). */
export interface StoredEntry {
  workoutId: string;
  name: string;
  rateMinutes: number;
  rateCalories: number;
  minutes: number;
  calories: number;
  /** Feature 006: gym entries share the entry key space; absent means a plain workout entry. */
  kind?: "gym";
  muscleGroup?: MuscleGroup;
  exerciseKind?: ExerciseKind;
  sets?: GymSet[];
  volumeKg?: number;
  /** Feature 007: one-line reason; present while calories/minutes are the AI's adjustment (FR-008, FR-013). */
  aiNote?: string;
  /** Feature 010: set when the member tapped "Looks right" on a flagged jump; dropped by any full save. */
  jumpConfirmedAt?: string;
  /** Treadmill details (Incline Treadmill Walk); informational. */
  inclinePct?: number;
  speedKmh?: number;
  /** Outdoor distance in km (Outdoor Walk); with it, calories follow the pace. */
  distanceKm?: number;
  /** Feature 041: how hard a class felt and what it worked; absent on entries logged without them. */
  intensity?: Intensity;
  focus?: Focus[];
  createdAt?: string;
  updatedAt?: string;
}

/** A logged entry as shown on a row, with the rate snapshot it was logged with (FR-010). */
export interface DayEntry {
  minutes: number;
  calories: number;
  rateMinutes: number;
  rateCalories: number;
  /** Feature 007: set when the AI adjusted this entry's calories; null otherwise. */
  aiNote: string | null;
  /** Feature 041: absent when not rated. */
  intensity?: Intensity;
  focus?: Focus[];
}

export interface DayRow {
  workoutId: string;
  name: string;
  /** No longer an active own workout (removed, or a former built-in activity) but logged on this day. */
  removed: boolean;
  defaultMinutes: number;
  defaultCalories: number;
  /** Feature 041: the activity's class type; absent for other activities and removed rows. */
  classType?: ClassType | undefined;
  entry: DayEntry | null;
}

export interface DayView {
  date: string;
  today: string;
  timezone: string;
  editable: boolean;
  rows: DayRow[];
  /** This day's gym entries, oldest first (feature 006). */
  gym: GymEntryView[];
  /** Total gym minutes, for the Strength training hint (FR-025). */
  gymMinutes: number;
  summary: Summary;
  /** Feature 041: this Monday–Sunday week's intensity minutes (own only); absent when not computed. */
  intensityWeek?: { minutes: number; goal: number };
}

export type DayChange =
  | { type: "tick"; workoutId: string }
  | { type: "untick"; workoutId: string }
  | { type: "setMinutes"; workoutId: string; minutes: number }
  | { type: "setClass"; workoutId: string; minutes: number; intensity: Intensity; focus: Focus[] };

function withSummary(view: Omit<DayView, "summary" | "gymMinutes">): DayView {
  const entries = [...view.rows.flatMap((r) => (r.entry ? [r.entry] : [])), ...view.gym];
  return { ...view, gymMinutes: summarize(view.gym).totalMinutes, summary: summarize(entries) };
}

export function buildDayView(input: {
  date: string;
  today: string;
  timezone: string;
  customWorkouts: readonly StoredCustomWorkout[];
  entries: readonly StoredEntry[];
  /** Feature 041: every entry of the viewed date's Monday–Sunday week, for intensity minutes. */
  weekEntries?: readonly StoredEntry[];
}): DayView {
  const workoutEntries = input.entries.filter((e) => !isGymEntry(e));
  const gym = input.entries
    .filter(isGymEntry)
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    .map(toGymEntryView);
  const byId = new Map(workoutEntries.map((e) => [e.workoutId, e]));
  const toEntry = (id: string) => {
    const e = byId.get(id);
    return e ? dayEntry(e) : null;
  };
  // Own workouts only (feature 007 removed the built-in list).
  const rows: DayRow[] = [];
  const customSorted = [...input.customWorkouts].sort((a, b) => a.name.localeCompare(b.name, "en"));
  for (const c of customSorted) {
    rows.push({
      workoutId: c.workoutId,
      name: c.name,
      removed: false,
      defaultMinutes: c.defaultMinutes,
      defaultCalories: c.defaultCalories,
      ...(c.classType ? { classType: c.classType } : {}),
      entry: toEntry(c.workoutId),
    });
  }
  const shown = new Set(rows.map((r) => r.workoutId));
  for (const e of workoutEntries) {
    if (shown.has(e.workoutId)) continue;
    rows.push({
      workoutId: e.workoutId,
      name: e.name,
      removed: true,
      defaultMinutes: e.rateMinutes,
      defaultCalories: e.rateCalories,
      entry: dayEntry(e),
    });
  }
  return withSummary({
    date: input.date,
    today: input.today,
    timezone: input.timezone,
    editable: isEditableDay(input.date, input.today),
    rows,
    gym,
    ...(input.weekEntries
      ? { intensityWeek: { minutes: intensityMinutes(input.weekEntries.filter((e) => !isGymEntry(e))), goal: INTENSITY_WEEK_GOAL } }
      : {}),
  });
}

function dayEntry(e: StoredEntry): DayEntry {
  return {
    minutes: e.minutes,
    calories: e.calories,
    rateMinutes: e.rateMinutes,
    rateCalories: e.rateCalories,
    aiNote: e.aiNote ?? null,
    ...(e.intensity ? { intensity: e.intensity } : {}),
    ...(e.focus?.length ? { focus: e.focus } : {}),
  };
}

/** Pure change used by the optimistic client; calories on a minutes change come from the entry's own rate. */
export function applyChange(view: DayView, change: DayChange): DayView {
  const rows = view.rows.map((row): DayRow => {
    if (row.workoutId !== change.workoutId) return row;
    if (change.type === "untick") return { ...row, entry: null };
    if (change.type === "tick") {
      if (row.entry || row.removed) return row;
      return {
        ...row,
        entry: {
          minutes: row.defaultMinutes,
          calories: row.defaultCalories,
          rateMinutes: row.defaultMinutes,
          rateCalories: row.defaultCalories,
          aiNote: null,
          // A class is logged as Moderate until the member says otherwise (feature 041).
          ...(row.classType ? { intensity: "moderate" as const } : {}),
        },
      };
    }
    // The new class rate needs the member's body weight, so calories wait for the server's view.
    if (change.type === "setClass") {
      if (!row.entry) return row;
      return {
        ...row,
        entry: {
          minutes: change.minutes,
          calories: row.entry.calories,
          rateMinutes: row.entry.rateMinutes,
          rateCalories: row.entry.rateCalories,
          aiNote: null,
          intensity: change.intensity,
          ...(change.focus.length ? { focus: change.focus } : {}),
        },
      };
    }
    const rm = row.entry?.rateMinutes ?? row.defaultMinutes;
    const rc = row.entry?.rateCalories ?? row.defaultCalories;
    return {
      ...row,
      // A member's minutes change replaces any AI adjustment (FR-013).
      entry: {
        minutes: change.minutes,
        calories: caloriesFor(rm, rc, change.minutes),
        rateMinutes: rm,
        rateCalories: rc,
        aiNote: null,
        ...(row.entry?.intensity ? { intensity: row.entry.intensity } : {}),
        ...(row.entry?.focus ? { focus: row.entry.focus } : {}),
      },
    };
  });
  return withSummary({ ...view, rows });
}
