import { describe, expect, it } from "vitest";
import {
  GYM_EXERCISES,
  cardioTotals,
  findGymExercise,
  formatLast,
  formatWeight,
  gymTotals,
  isExerciseNameTaken,
  isGymId,
  parseMinutes,
  parseReps,
  parseWeight,
  topSet,
  dayGymVolume,
  findGymExerciseByName,
  treadmillCalories,
  cardioEntryTotals,
  paceTooFast,
  parseDistance,
  stampDoneAt,
} from "../src/domain/gym";
import { normalizeWorkoutName } from "../src/domain/workouts";

const sets = (n: number, weightKg: number, reps: number, completed = true) =>
  Array.from({ length: n }, (_, i) => ({ setNumber: i + 1, weightKg, reps, completed }));

describe("GYM_EXERCISES", () => {
  it("has the 50 built-in exercises in their groups", () => {
    const byGroup = (g: string) => GYM_EXERCISES.filter((e) => e.group === g).map((e) => e.name);
    expect(GYM_EXERCISES).toHaveLength(50);
    expect(byGroup("chest")).toEqual(["Bench Press", "Incline Dumbbell Press", "Cable Flyes", "Chest Dips", "Machine Chest Press", "Machine Pec Fly", "Dumbbell Fly", "Dumbbell Pullover"]);
    expect(byGroup("back")).toEqual(["Deadlift", "Lat Pulldown", "Bent-Over Row", "Seated Cable Row", "Pull-Ups", "T-Bar Row", "Straight Arm Pulldown", "Back Extension"]);
    expect(byGroup("legs")).toEqual(["Barbell Squat", "Leg Press", "Romanian Deadlift", "Leg Extension", "Hamstring Curl", "Calf Raises"]);
    expect(byGroup("shoulders")).toEqual(["Overhead Press", "Lateral Raises", "Face Pulls", "Rear Delt Flyes", "Front Raises", "Seated Dumbbell Shoulder Press", "Arnold Press", "Upright Rows"]);
    expect(byGroup("arms")).toEqual(["Bicep Curl", "Hammer Curl", "Tricep Pushdown", "Skullcrushers", "Wrist Curl", "Reverse Wrist Curl", "Incline Dumbbell Curl", "Overhead Cable Extension"]);
    expect(byGroup("core")).toEqual(["Hanging Leg Raises", "Cable Crunch", "Sit-Ups", "Russian Twists", "Bicycle Crunches", "Pallof Press", "Bird Dog", "Dead Bug", "V-Up"]);
    expect(byGroup("cardio")).toEqual(["Incline Treadmill Walk", "Stairmaster", "Outdoor Walk"]);
  });

  it("uses unique gx- ids and names that clash with nothing", () => {
    expect(GYM_EXERCISES.every((e) => /^gx-[a-z0-9-]+$/.test(e.id))).toBe(true);
    expect(new Set(GYM_EXERCISES.map((e) => e.id)).size).toBe(50);
    const names = GYM_EXERCISES.map((e) => normalizeWorkoutName(e.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it("only cardio items are cardio, with their rates", () => {
    expect(GYM_EXERCISES.filter((e) => e.kind === "cardio").map((e) => e.id)).toEqual(["gx-incline-treadmill-walk", "gx-stairmaster", "gx-outdoor-walk"]);
    expect(findGymExercise("gx-outdoor-walk", GYM_EXERCISES)).toMatchObject({ rateMinutes: 20, rateCalories: 90, distance: true });
    expect(findGymExercise("gx-incline-treadmill-walk", GYM_EXERCISES)).toMatchObject({ rateMinutes: 20, rateCalories: 140 });
    expect(findGymExercise("gx-stairmaster", GYM_EXERCISES)).toMatchObject({ rateMinutes: 20, rateCalories: 180 });
  });

  it("isGymId recognises gx- and gc- only", () => {
    expect(isGymId("gx-bench-press")).toBe(true);
    expect(isGymId("gc-123")).toBe(true);
    expect(isGymId("std-running")).toBe(false);
    expect(isGymId("c-123")).toBe(false);
  });
});

describe("gymTotals (FR-013 worked examples)", () => {
  it.each([
    [sets(3, 80, 8), { volumeKg: 1920, minutes: 8, calories: 45 }],
    [sets(5, 60, 5), { volumeKg: 1500, minutes: 13, calories: 75 }],
    [sets(1, 20, 10), { volumeKg: 200, minutes: 3, calories: 15 }],
    [sets(4, 0, 12), { volumeKg: 0, minutes: 10, calories: 60 }],
    [sets(2, 62.5, 7), { volumeKg: 875, minutes: 5, calories: 30 }],
    [sets(3, 60, 10), { volumeKg: 1800, minutes: 8, calories: 45 }],
  ])("%#", (s, expected) => {
    expect(gymTotals(s)).toEqual(expected);
  });

  it("keeps one decimal of volume without float drift", () => {
    const t = (weightKg: number, reps: number) => ({ weightKg, reps, completed: true });
    expect(gymTotals([t(0.5, 3), t(22.5, 7)]).volumeKg).toBe(159);
    expect(gymTotals([t(2.5, 1), t(0.5, 1)]).volumeKg).toBe(3);
    expect(gymTotals([t(0.5, 1)]).volumeKg).toBe(0.5);
  });

  it("counts ticked sets only: drafts add no volume, minutes or calories (feature 025)", () => {
    expect(gymTotals(sets(6, 75, 8, false))).toEqual({ volumeKg: 0, minutes: 0, calories: 0 });
    expect(gymTotals([...sets(1, 60, 10), ...sets(2, 60, 10, false)])).toEqual({ volumeKg: 600, minutes: 3, calories: 15 });
  });

  it("cardio uses the 002 rate rule", () => {
    expect(cardioTotals(20, 140, 25)).toEqual({ minutes: 25, calories: 175 });
    expect(cardioTotals(20, 180, 20)).toEqual({ minutes: 20, calories: 180 });
  });
});

describe("topSet and formatLast", () => {
  it("picks heaviest, then most reps, then earliest", () => {
    const s = [
      { setNumber: 1, weightKg: 60, reps: 10 },
      { setNumber: 2, weightKg: 80, reps: 6 },
      { setNumber: 3, weightKg: 80, reps: 8 },
      { setNumber: 4, weightKg: 80, reps: 8 },
    ];
    expect(topSet(s)).toEqual({ weightKg: 80, reps: 8, setNumber: 3 });
    expect(topSet([])).toBeNull();
  });

  it("renders kg and BW", () => {
    expect(formatLast({ weightKg: 80, reps: 8 })).toBe("Last: 80 kg · 8");
    expect(formatLast({ weightKg: 62.5, reps: 5 })).toBe("Last: 62.5 kg · 5");
    expect(formatLast({ weightKg: 0, reps: 12 })).toBe("Last: BW · 12");
    expect(formatWeight(0)).toBe("BW");
  });
});

describe("parsers", () => {
  it("parseWeight accepts 0.5 steps 0–500, comma decimals", () => {
    for (const [raw, v] of [["62.5", 62.5], ["62,5", 62.5], ["0", 0], ["500", 500], [" 80 ", 80], [".5", 0.5]] as const) {
      expect(parseWeight(raw)).toEqual({ ok: true, value: v });
    }
    for (const raw of ["62.3", "-1", "500.5", "abc", "", "1e2"]) {
      expect(parseWeight(raw).ok).toBe(false);
    }
  });

  it("parseReps accepts whole 1–100", () => {
    expect(parseReps("8")).toEqual({ ok: true, value: 8 });
    expect(parseReps("100")).toEqual({ ok: true, value: 100 });
    for (const raw of ["0", "1.5", "101", "-2", "x", ""]) expect(parseReps(raw).ok).toBe(false);
  });

  it("parseMinutes accepts whole 1–600", () => {
    expect(parseMinutes("25")).toEqual({ ok: true, value: 25 });
    for (const raw of ["0", "601", "2.5"]) expect(parseMinutes(raw).ok).toBe(false);
  });
});

describe("own exercise names", () => {
  it("clash with built-ins and own names ignoring case and spaces", () => {
    expect(isExerciseNameTaken("  bench   press ", [], GYM_EXERCISES)).toBe(true);
    expect(isExerciseNameTaken("Hip Thrust", ["hip thrust"], GYM_EXERCISES)).toBe(true);
    expect(isExerciseNameTaken("Hip Thrust", ["Cable Kickback"], GYM_EXERCISES)).toBe(false);
  });
});

describe("dayGymVolume (feature 007)", () => {
  const base = { name: "x", rateMinutes: 1, rateCalories: 1, minutes: 5, calories: 10 };
  it("is 0 for no entries", () => expect(dayGymVolume([])).toBe(0));
  it("sums the volume of gym lifts only", () => {
    expect(
      dayGymVolume([
        { ...base, workoutId: "gx-a", kind: "gym", exerciseKind: "strength", volumeKg: 1440 },
        { ...base, workoutId: "gx-b", kind: "gym", exerciseKind: "strength", volumeKg: 562.5 },
        { ...base, workoutId: "gx-run", kind: "gym", exerciseKind: "cardio" },
        { ...base, workoutId: "c-padel", volumeKg: 999 },
      ]),
    ).toBe(2002.5);
  });
});

describe("findGymExerciseByName (feature 007)", () => {
  const own = [
    { exerciseId: "gc-1", name: "Zercher Squat" },
    { exerciseId: "gc-2", name: "Old Move", removedAt: "t" },
  ];
  it("matches built-ins ignoring case and spacing", () => {
    expect(findGymExerciseByName("  bench   PRESS ", own, GYM_EXERCISES)).toBe("gx-bench-press");
  });
  it("matches the member's active own exercises", () => {
    expect(findGymExerciseByName("zercher squat", own, GYM_EXERCISES)).toBe("gc-1");
  });
  it("ignores removed own exercises and unknown names", () => {
    expect(findGymExerciseByName("Old Move", own, GYM_EXERCISES)).toBeNull();
    expect(findGymExerciseByName("Benchpress", own, GYM_EXERCISES)).toBeNull();
  });
});

describe("treadmillCalories (ACSM)", () => {
  it("walking: incline and body weight raise the burn; running speeds use the running equation", () => {
    expect(treadmillCalories({ minutes: 30, inclinePct: 12, speedKmh: 5, bodyWeightKg: 75 })).toBe(336);
    expect(treadmillCalories({ minutes: 30, inclinePct: 0, speedKmh: 5, bodyWeightKg: 75 })).toBe(133);
    expect(treadmillCalories({ minutes: 30, inclinePct: 12, speedKmh: 5, bodyWeightKg: 90 })).toBe(403);
    expect(treadmillCalories({ minutes: 30, inclinePct: 1, speedKmh: 10, bodyWeightKg: 75 })).toBe(431);
  });
});

describe("outdoor distance", () => {
  it("calories follow the average pace on level ground at body weight; without a distance, the rate", () => {
    // 4.04 km in 51 min ≈ 4.75 km/h.
    expect(cardioEntryTotals({ rateMinutes: 20, rateCalories: 90, minutes: 51, outdoor: { distanceKm: 4.04, bodyWeightKg: 75 } })).toEqual({ minutes: 51, calories: 218 });
    expect(cardioEntryTotals({ rateMinutes: 20, rateCalories: 90, minutes: 51, outdoor: { distanceKm: 4.04, bodyWeightKg: 90 } }).calories).toBe(262);
    expect(cardioEntryTotals({ rateMinutes: 20, rateCalories: 90, minutes: 51, outdoor: { distanceKm: null, bodyWeightKg: 75 } }).calories).toBe(230);
    expect(cardioEntryTotals({ rateMinutes: 20, rateCalories: 90, minutes: 51 }).calories).toBe(230);
  });

  it("parses up to two decimals within range and spots impossible paces", () => {
    expect(parseDistance("4.04")).toEqual({ ok: true, value: 4.04 });
    expect(parseDistance("4,04")).toEqual({ ok: true, value: 4.04 });
    expect(parseDistance("4.045").ok).toBe(false);
    expect(parseDistance("0").ok).toBe(false);
    expect(parseDistance("151").ok).toBe(false);
    expect(paceTooFast(4.04, 51)).toBe(false);
    expect(paceTooFast(30, 60)).toBe(true);
  });
});

describe("stampDoneAt (feature 023)", () => {
  const set = (completed: boolean, doneAt?: string) => ({ setNumber: 1, weightKg: 50, reps: 10, completed, ...(doneAt ? { doneAt } : {}) });
  it("keeps the first tick time, stamps new ticks and drops unticked", () => {
    const prev = [set(true, "T1"), set(false), set(true, "T2"), set(true)];
    const next = [set(true), set(true), set(false), set(true), set(true)];
    expect(stampDoneAt(prev, next, "NOW").map((s) => s.doneAt)).toEqual(["T1", "NOW", undefined, undefined, "NOW"]);
  });
});
