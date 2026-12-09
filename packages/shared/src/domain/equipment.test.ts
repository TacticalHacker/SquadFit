import { describe, expect, it } from "vitest";
import { applyPastAnswer, matchDuplicate, setVolumeTenths, variantOf } from "./equipment";
import { GYM_EXERCISES } from "./gym";

describe("equipment (feature 029)", () => {
  it("counts both dumbbells and both arms, everything else as typed", () => {
    const set = { reps: 10, weightKg: 15 };
    expect(setVolumeTenths({ ...set, equipment: "dumbbell" })).toBe(3000);
    expect(setVolumeTenths({ ...set, equipment: "dumbbell", oneArm: true })).toBe(3000);
    expect(setVolumeTenths({ ...set, equipment: "cable", oneArm: true })).toBe(3000);
    expect(setVolumeTenths({ ...set, equipment: "cable" })).toBe(1500);
    expect(setVolumeTenths({ ...set, equipment: "barbell" })).toBe(1500);
    expect(setVolumeTenths(set)).toBe(1500);
    expect(variantOf({ equipment: "unknown" })).toBeNull();
  });

  it("matches duplicate names to the merged exercise, and nothing else", () => {
    expect(matchDuplicate("Single arm Lat Pulldown", GYM_EXERCISES)).toEqual({ exerciseId: "gx-lat-pulldown", equipment: "cable", oneArm: true });
    expect(matchDuplicate("Dumbbell Bicep Curl", GYM_EXERCISES)).toEqual({ exerciseId: "gx-bicep-curl", equipment: "dumbbell" });
    expect(matchDuplicate("EZ Bar Curl", GYM_EXERCISES)).toEqual({ exerciseId: "gx-bicep-curl", equipment: "barbell" });
    expect(matchDuplicate("Spider Curl", GYM_EXERCISES)).toBeNull();
    expect(matchDuplicate("Dumbbell Leg Press", GYM_EXERCISES)).toBeNull();
  });

  it("answers the past-log question without touching classified sets or ticks", () => {
    const sets = [
      { weightKg: 37.5, completed: true, doneAt: "2026-01-01T00:00:00.000Z" },
      { weightKg: 20, completed: true, equipment: "cable" as const },
    ];
    expect(applyPastAnswer(sets, "bothDumbbells", ["dumbbell", "barbell"])).toEqual([
      { weightKg: 19, completed: true, doneAt: "2026-01-01T00:00:00.000Z", equipment: "dumbbell" },
      sets[1],
    ]);
    expect(applyPastAnswer(sets, "skip", [])![0]!).toMatchObject({ equipment: "unknown", weightKg: 37.5 });
    expect(applyPastAnswer([sets[1]!], "perDumbbell", [])).toBeNull();
  });
});
