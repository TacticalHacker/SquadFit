import type { GymDraft, GymExerciseView } from "@calci/shared";

/**
 * Feature 045 (Workouts mockup, "Today's plan"): what the member has on the go today, worked out on the phone from
 * the day's view and this browser's drafts. Nothing is stored or sent. The app has no workout plans, so "today" is
 * the exercises logged or drafted on the viewed day, in the order the member started them.
 */

/** One set as the card needs it (a saved set or a drawer row). */
interface PlanSet {
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface TodayRow {
  exerciseId: string;
  name: string;
  kind: GymExerciseView["kind"];
  /** Logged sets, and every set (logged or still to do). Cardio: 1 of 1 once logged. */
  done: number;
  total: number;
  /** Cardio minutes, or null. */
  minutes: number | null;
  /** The 1-based set to log next, or null when nothing is left (or for cardio). */
  nextSet: number | null;
  /** The set waiting to be logged, as filled in (weight and reps), or null. */
  next: { weightKg: number; reps: number } | null;
  /** Last session's matching set (or top set), for "Last time …". */
  last: { weightKg: number; reps: number } | null;
  /** Ticked volume on the saved entry, for "3 sets · 1,740 kg". */
  volumeKg: number | null;
  /** On this phone only (not saved yet), and whether an automatic save failed for it. */
  draft: boolean;
  unsent: boolean;
  /** When it was last touched: the draft's save time or the entry's update time (ISO). */
  touchedAt: string;
}

/** Reads a draft for one exercise (injected so the class can be tested without a browser). */
export type DraftReader = (exerciseId: string) => GymDraft | null;

export class TodayPlan {
  private readonly list: readonly TodayRow[];

  /**
   * `exercises`: the day's view. `draftIds`: exercises with a draft in this browser (`readDraft` gives its content),
   * `unsentIds`: the ones an automatic save couldn't send.
   */
  constructor(
    exercises: readonly GymExerciseView[],
    draftIds: ReadonlySet<string>,
    unsentIds: ReadonlySet<string>,
    private readonly readDraft: DraftReader,
  ) {
    this.list = exercises
      .filter((e) => e.entry !== null || draftIds.has(e.exerciseId))
      .map((e) => this.rowOf(e, draftIds.has(e.exerciseId) ? this.readDraft(e.exerciseId) : null, unsentIds.has(e.exerciseId)))
      .sort((a, b) => a.touchedAt.localeCompare(b.touchedAt));
  }

  /** Every exercise on the go today, oldest first (so the list reads in the order they were done). */
  rows(): readonly TodayRow[] {
    return this.list;
  }

  /** The strength exercise to carry on with: the most recently touched one that still has a set to log. */
  resume(): TodayRow | null {
    let pick: TodayRow | null = null;
    for (const r of this.list) if (r.nextSet !== null && (pick === null || r.touchedAt >= pick.touchedAt)) pick = r;
    return pick;
  }

  /** Logged sets out of every set today (strength only). */
  sets(): { done: number; total: number } {
    return this.list.reduce((acc, r) => (r.kind === "strength" ? { done: acc.done + r.done, total: acc.total + r.total } : acc), { done: 0, total: 0 });
  }

  private rowOf(e: GymExerciseView, draft: GymDraft | null, unsent: boolean): TodayRow {
    const touchedAt = draft?.savedAt ?? e.entry?.updatedAt ?? "";
    if (e.kind === "cardio") {
      const minutes = draft?.state.minutes ?? e.entry?.minutes ?? null;
      const logged = e.entry !== null;
      return { ...this.base(e, draft, unsent, touchedAt), done: logged ? 1 : 0, total: 1, minutes, volumeKg: null };
    }
    // A draft is newer than the saved entry (it holds what is on screen), so it wins.
    const sets: readonly PlanSet[] = draft ? draft.state.rows : (e.entry?.sets ?? []);
    const done = sets.filter((s) => s.completed).length;
    const open = sets.findIndex((s) => !s.completed);
    const lastSets = e.last?.sets ?? null;
    const lastSet = open >= 0 ? (lastSets?.[open] ?? null) : null;
    const lastTop = lastSet ?? e.last?.top ?? null;
    return {
      ...this.base(e, draft, unsent, touchedAt),
      done,
      total: sets.length,
      minutes: null,
      nextSet: open >= 0 ? open + 1 : null,
      next: open >= 0 ? { weightKg: sets[open]!.weightKg, reps: sets[open]!.reps } : null,
      last: lastTop ? { weightKg: lastTop.weightKg, reps: lastTop.reps } : null,
      volumeKg: e.entry?.volumeKg ?? null,
    };
  }

  private base(e: GymExerciseView, draft: GymDraft | null, unsent: boolean, touchedAt: string) {
    return {
      exerciseId: e.exerciseId,
      name: e.name,
      kind: e.kind,
      nextSet: null,
      next: null,
      last: null,
      draft: draft !== null,
      unsent,
      touchedAt,
    };
  }
}
