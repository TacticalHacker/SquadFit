import { describe, expect, it } from "vitest";
import type { GymDraft, GymExerciseView } from "@calci/shared";
import { TodayPlan } from "./today-plan";

const set = (weightKg: number, reps: number, completed: boolean) => ({ setNumber: 1, weightKg, reps, completed });

function strength(id: string, sets: ReturnType<typeof set>[] | null, updatedAt = "2026-12-28T10:00:00.000Z"): GymExerciseView {
  return {
    exerciseId: id,
    name: id,
    kind: "strength",
    entry: sets ? ({ sets, volumeKg: 640, minutes: 5, updatedAt } as never) : null,
    last: { date: "2026-12-25", sets: [set(70, 8, true), set(70, 8, true), set(72.5, 6, true)], minutes: 8, top: { weightKg: 72.5, reps: 6 } },
  } as unknown as GymExerciseView;
}

const none = new Set<string>();

describe("TodayPlan", () => {
  it("lists logged exercises oldest first and counts logged sets", () => {
    const plan = new TodayPlan(
      [strength("squat", [set(90, 6, true), set(90, 6, false)], "2026-12-28T11:00:00.000Z"), strength("bench", [set(70, 8, true)], "2026-12-28T10:00:00.000Z"), strength("row", null)],
      none,
      none,
      () => null,
    );
    expect(plan.rows().map((r) => [r.exerciseId, r.done, r.total])).toEqual([
      ["bench", 1, 1],
      ["squat", 1, 2],
    ]);
    expect(plan.sets()).toEqual({ done: 2, total: 3 });
  });

  it("resumes the latest exercise with a set left, with that set's last-time values", () => {
    const plan = new TodayPlan(
      [strength("bench", [set(70, 8, true), set(70, 8, true), set(75, 8, false)], "2026-12-28T09:00:00.000Z"), strength("squat", [set(90, 6, true)], "2026-12-28T11:00:00.000Z")],
      none,
      none,
      () => null,
    );
    expect(plan.resume()).toMatchObject({ exerciseId: "bench", nextSet: 3, next: { weightKg: 75, reps: 8 }, last: { weightKg: 72.5, reps: 6 } });
  });

  it("prefers this phone's draft over the saved entry, and marks it unsent", () => {
    const draft = {
      v: 1,
      savedAt: "2026-12-28T12:00:00.000Z",
      baseUpdatedAt: null,
      unsent: true,
      state: { mode: "strength", defaultReps: 8, rows: [set(80, 5, true), set(80, 5, false)], minutes: 0, dirty: true },
    } as unknown as GymDraft;
    const plan = new TodayPlan([strength("dl", null)], new Set(["dl"]), new Set(["dl"]), () => draft);
    expect(plan.rows()[0]).toMatchObject({ draft: true, unsent: true, done: 1, total: 2, nextSet: 2 });
    expect(plan.resume()?.exerciseId).toBe("dl");
  });

  it("has nothing to resume when every set is logged", () => {
    const plan = new TodayPlan([strength("bench", [set(70, 8, true)])], none, none, () => null);
    expect(plan.resume()).toBeNull();
  });
});
