import { describe, expect, it } from "vitest";
import { draftSetsByDay } from "../src/domain/gym-drafts";

const set = (completed: boolean) => ({ setNumber: 1, reps: 8, weightKg: 60, completed });
const gym = (date: string, sets: boolean[], exerciseKind: "strength" | "cardio" = "strength") => ({
  date,
  kind: "gym" as const,
  exerciseKind,
  sets: sets.map(set),
});

describe("draftSetsByDay (feature 025)", () => {
  it("counts unticked strength sets per day, newest first", () => {
    expect(
      draftSetsByDay([
        gym("2026-11-30", [false]),
        gym("2026-12-01", [true, false, false]),
        gym("2026-12-01", [false]),
      ]),
    ).toEqual([
      { date: "2026-12-01", sets: 3 },
      { date: "2026-11-30", sets: 1 },
    ]);
  });

  it("skips days with no drafts, cardio and plain activity entries", () => {
    expect(draftSetsByDay([gym("2026-12-01", [true]), gym("2026-12-01", [], "cardio"), { date: "2026-11-30" }])).toEqual([]);
  });
});
