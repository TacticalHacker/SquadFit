import { describe, expect, it } from "vitest";
import { isDumbbell, raidTodayLine, raidTonnesLine, setSummary, stillToContributeLine, trainedTodayLine, trainingNowLine, streakDays, weekCompare } from "./plain";

const s = (weightKg: number, reps: number, completed = true) => ({ weightKg, reps, completed });

describe("plain wording", () => {
  it("summarises sets the way a non-lifter reads them", () => {
    expect(setSummary([s(15, 10), s(15, 10), s(15, 10)], false)).toBe("3 sets of 10 reps at 15 kg");
    expect(setSummary([s(25, 10), s(30, 10), s(35, 10)], false)).toBe("3 sets · 25 kg → 30 kg → 35 kg · 10 reps each");
    expect(setSummary([s(25, 12), s(30, 10), s(35, 8), s(40, 1, false)], false)).toBe("3 sets · 25 kg → 30 kg → 35 kg · 12, 10, 8 reps");
    expect(setSummary([s(15, 12), s(15, 10)], true)).toBe("2 sets at 15 kg per dumbbell · 12, 10 reps");
    expect(setSummary([s(0, 15), s(0, 12)], false)).toBe("2 sets · 15, 12 reps");
    expect(setSummary([s(20, 5, false)], false)).toBe("No sets finished");
  });

  it("compares this week's weight lifted with last week", () => {
    expect(weekCompare(1080, 1000)).toBe("8% more than last week");
    expect(weekCompare(500, 1000)).toBe("50% less than last week so far");
    expect(weekCompare(1000, 1000)).toBe("Same as last week");
    expect(weekCompare(800, 0)).toBeNull();
  });

  it("hides a zero streak and knows dumbbell lifts", () => {
    expect(streakDays(0)).toBe("");
    expect(streakDays(9)).toBe("9-day streak");
    expect(isDumbbell("gx-incline-dumbbell-press", "Incline Dumbbell Press")).toBe(true);
    expect(isDumbbell("gx-hammer-curl", "Hammer Curl")).toBe(true);
    expect(isDumbbell("gx-bench-press", "Bench Press")).toBe(false);
  });
});

describe("squad strip wording (feature 023)", () => {
  it("reads naturally", () => {
    expect(trainedTodayLine(3, 5)).toBe("3 of 5 trained today");
    expect(trainedTodayLine(5, 5)).toBe("Whole squad trained today");
    expect([[], ["Amit"], ["Amit", "Nikhil"], ["Amit", "Nikhil", "Ravi"]].map(trainingNowLine)).toEqual([
      null,
      "Amit is training now",
      "Amit and Nikhil are training now",
      "Amit +2 are training now",
    ]);
    expect(raidTonnesLine(6_500, 120_000)).toBe("6.5 / 120 t");
    expect(raidTodayLine(6_500, 7_600, 15)).toBe("Today 6.5 / 7.6 t · 15 days left");
    expect(stillToContributeLine(1)).toBe("1 member still to contribute");
    expect(stillToContributeLine(0)).toBeNull();
  });
});
