import { describe, expect, it } from "vitest";
import { handle as confirm } from "../src/handlers/gym-entry-confirm-put";
import { migrateEquipment } from "../src/lib/equipment-migrate";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";

const at = "2026-10-01T10:00:00.000Z";
const old = (date: string, workoutId: string, name: string, weightKg: number) => ({
  date,
  workoutId,
  name,
  kind: "gym" as const,
  muscleGroup: "arms" as const,
  exerciseKind: "strength" as const,
  rateMinutes: 5,
  rateCalories: 30,
  minutes: 3,
  calories: 15,
  volumeKg: weightKg * 10,
  sets: [{ setNumber: 1, reps: 10, weightKg, completed: true }],
  createdAt: at,
  updatedAt: at,
});

describe("past-log answer (feature 029)", () => {
  it("changes only the caller's weight, equipment and volume, once", async () => {
    const { deps, profiles, gym, workouts } = makeDeps("2026-11-11T10:00:00.000Z");
    await seedProfile(profiles);
    await seedProfile(profiles, "user-2", "Asia/Kolkata", "bob");
    await gym.putGymEntry("user-1", old("2026-10-01", "gx-bicep-curl", "Bicep Curl", 40));
    await gym.putGymEntry("user-2", old("2026-10-01", "gx-bicep-curl", "Bicep Curl", 40));
    const answer = () =>
      confirm(makeEvent({ pathParameters: { date: "2026-11-11", exerciseId: "gx-bicep-curl" }, body: { pastLogs: "bothDumbbells" } }), deps).then(parse);

    expect((await answer()).status).toBe(200);
    expect(await workouts.getEntry("user-1", "2026-10-01", "gx-bicep-curl")).toMatchObject({
      sets: [{ weightKg: 20, equipment: "dumbbell", completed: true }],
      volumeKg: 400,
      calories: 15,
      updatedAt: at,
    });
    expect((await workouts.getEntry("user-2", "2026-10-01", "gx-bicep-curl"))?.sets?.[0]).not.toHaveProperty("equipment");
    expect((await answer()).status).toBe(404);
  });
});

describe("equipment migration (feature 029)", () => {
  it("previews without writing, then combines a duplicate into the same day", async () => {
    const { deps, profiles, gym, workouts } = makeDeps("2026-11-11T10:00:00.000Z");
    await seedProfile(profiles);
    await gym.putOwnExercise("user-1", { exerciseId: "gc-1", name: "Single arm Lat Pulldown", group: "back", createdAt: at, updatedAt: at });
    await gym.putGymEntry("user-1", old("2026-10-01", "gx-lat-pulldown", "Lat Pulldown", 50));
    await gym.putGymEntry("user-1", old("2026-10-01", "gc-1", "Single arm Lat Pulldown", 20));

    const preview = await migrateEquipment(deps, { apply: false });
    expect(preview.merges).toEqual({ "Single arm Lat Pulldown → Lat Pulldown (cable, one arm)": 1 });
    expect(await workouts.getEntry("user-1", "2026-10-01", "gc-1")).not.toBeNull();

    await migrateEquipment(deps, { apply: true });
    expect(await workouts.getEntry("user-1", "2026-10-01", "gc-1")).toBeNull();
    expect(await workouts.getEntry("user-1", "2026-10-01", "gx-lat-pulldown")).toMatchObject({
      sets: [{ weightKg: 50, equipment: "cable" }, { setNumber: 2, weightKg: 20, equipment: "cable", oneArm: true }],
      volumeKg: 900,
      calories: 30,
    });
    expect((await migrateEquipment(deps, { apply: true })).merges).toEqual({});
  });
});
