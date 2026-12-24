import { describe, expect, it } from "vitest";
import { classCalories, classRate, intensityMinutes, parseClassUtterance } from "../src/domain/classes";

describe("classRate / classCalories (FR-002)", () => {
  it("uses the Compendium MET at the member's weight: Zumba, moderate, 70 kg, 45 min = 341 kcal", () => {
    expect(classRate("zumba", "moderate", 70)).toEqual({ rateMinutes: 60, rateCalories: 455 });
    expect(classCalories("zumba", "moderate", 70, 45)).toBe(341);
  });
  it("hard burns more than easy for the same class and minutes", () => {
    expect(classCalories("power_yoga", "hard", 60, 60)).toBeGreaterThan(classCalories("power_yoga", "easy", 60, 60));
  });
});

describe("intensityMinutes (FR-007)", () => {
  it("counts moderate once, hard twice, easy and unset not at all", () => {
    expect(
      intensityMinutes([
        { minutes: 45, intensity: "hard" },
        { minutes: 60, intensity: "easy" },
        { minutes: 30, intensity: "moderate" },
        { minutes: 40 },
      ]),
    ).toBe(120);
  });
});

describe("parseClassUtterance (FR-009)", () => {
  const today = "2026-12-09"; // a Wednesday
  const own = [
    { workoutId: "c-1", name: "Zumba", classType: "zumba" as const },
    { workoutId: "c-2", name: "Badminton", classType: null },
  ];

  it("reads class, minutes in words, intensity and focus", () => {
    expect(parseClassUtterance("forty five minutes of zoomba, hard, mostly legs", own, today)).toEqual({
      match: { kind: "activity", workoutId: "c-1", name: "Zumba" },
      minutes: 45,
      intensity: "hard",
      focus: ["lower"],
      date: today,
      dayLocked: false,
    });
  });

  it("offers a class the member doesn't have yet, with hours and a past day", () => {
    const r = parseClassUtterance("Yesterday power yoga for an hour and a half, easy, core and upper body", own, today);
    expect(r.match).toEqual({ kind: "class", classType: "power_yoga" });
    expect(r.minutes).toBe(90);
    expect(r.intensity).toBe("easy");
    expect(r.focus).toEqual(["upper", "core"]);
    expect(r.date).toBe("2026-12-08");
  });

  it("matches any own activity by name and leaves unknown parts empty", () => {
    const r = parseClassUtterance("badminton 30 min", own, today);
    expect(r.match).toEqual({ kind: "activity", workoutId: "c-2", name: "Badminton" });
    expect(r.minutes).toBe(30);
    expect(r.intensity).toBeNull();
    expect(r.focus).toEqual([]);
  });

  it("flags a day outside the edit window", () => {
    const r = parseClassUtterance("crossfit on friday", own, today);
    expect(r.match).toEqual({ kind: "class", classType: "crossfit" });
    expect(r.dayLocked).toBe(true);
    expect(r.date).toBe(today);
  });
});
