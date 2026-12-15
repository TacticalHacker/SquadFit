import { describe, expect, it } from "vitest";
import {
  breaksFast,
  buildFastingView,
  fastedToday,
  fastingDisplay,
  fastingRatio,
  hitDayOf,
  lowIntake,
  mealTimes,
  proteinTip,
  walkFasts,
  windowCloseAt,
  windowHitDates,
  windowOpensFor,
  type FastEvent,
  type MealLike,
} from "../src/domain/fasting";
import { zonedInstant } from "../src/domain/raid";

const TZ = "Asia/Kolkata";
/** Local wall time in Kolkata as an ISO instant: at("2026-12-09", "20:00"). */
const at = (date: string, time: string) => zonedInstant(date, time, TZ);
const walk = (meals: string[], now: string, events: FastEvent[] = [], windowOpensAt: string | null = null) =>
  walkFasts({ meals, events, plan: "16:8", windowOpensAt, timezone: TZ, now: new Date(now) });
const meal = (date: string, time: string, name = "Dal rice", calories = 450, logDate = date): MealLike => ({
  date,
  createdAt: at(logDate, time),
  name,
  calories,
  source: "typed",
});

describe("breaksFast", () => {
  it("ignores water, black coffee, plain tea and entries under 10 kcal", () => {
    expect(breaksFast({ name: "Black coffee", calories: 5, source: "typed" })).toBe(false);
    expect(breaksFast({ name: "Black Coffee", calories: 12, source: "typed" })).toBe(false);
    expect(breaksFast({ name: "Green tea", calories: 15, source: "typed" })).toBe(false);
    expect(breaksFast({ name: "Water", calories: 0, source: "typed" })).toBe(false);
    expect(breaksFast({ name: "Pickle", calories: 9, source: "typed" })).toBe(false);
    expect(breaksFast({ name: "Coconut water", calories: 45, source: "typed" })).toBe(true);
    // "Tea" with milk and sugar is chai: the drink name only counts at low calories.
    expect(breaksFast({ name: "Tea", calories: 80, source: "typed" })).toBe(true);
    expect(breaksFast({ name: "Chai with milk and sugar", calories: 90, source: "standard" })).toBe(true);
  });

  it("counts a photo meal awaiting its estimate, but not a resolved one under 10 kcal", () => {
    expect(breaksFast({ name: "Photo meal", calories: 0, source: "photo", photo: { status: "pending" } })).toBe(true);
    expect(breaksFast({ name: "Photo meal", calories: 5, source: "photo", photo: { status: "ai" } })).toBe(false);
  });
});

describe("mealTimes", () => {
  it("uses the log time, only for entries logged on their own day", () => {
    const times = mealTimes([meal("2026-12-09", "20:00"), meal("2026-12-09", "09:00", "Dinner", 600, "2026-12-10"), meal("2026-12-10", "08:00", "Water", 0)], TZ);
    expect(times).toEqual([at("2026-12-09", "20:00")]);
  });
});

describe("walkFasts", () => {
  it("a meal ends the running fast at its time and opens the window", () => {
    const t = walk([at("2026-12-09", "20:00"), at("2026-12-10", "12:30")], at("2026-12-10", "13:00"));
    expect(t.fasts).toEqual([{ startAt: at("2026-12-09", "20:00"), endAt: at("2026-12-10", "12:30"), source: "meal" }]);
    expect(t.window).toEqual({ openAt: at("2026-12-10", "12:30"), closeAt: at("2026-12-10", "20:30") });
    expect(t.current).toBeNull();
  });

  it("the last meal before the window closes starts the next fast; a later snack moves the start", () => {
    const meals = [at("2026-12-09", "20:00"), at("2026-12-10", "12:30"), at("2026-12-10", "19:30")];
    expect(walk(meals, at("2026-12-10", "21:00")).current).toEqual({ startAt: at("2026-12-10", "19:30"), source: "meal" });
    const withSnack = walk([...meals, at("2026-12-10", "22:00")], at("2026-12-10", "23:00"));
    expect(withSnack.current).toEqual({ startAt: at("2026-12-10", "22:00"), source: "meal" });
    expect(withSnack.fasts).toHaveLength(1);
  });

  it("a manual end later than the last meal opens the window from that moment", () => {
    const t = walk([at("2026-12-09", "20:00")], at("2026-12-10", "11:30"), [{ kind: "end", at: at("2026-12-10", "11:00"), setAt: at("2026-12-10", "11:00") }]);
    expect(t.fasts).toEqual([{ startAt: at("2026-12-09", "20:00"), endAt: at("2026-12-10", "11:00"), source: "meal" }]);
    expect(t.window?.closeAt).toBe(at("2026-12-10", "19:00"));
  });

  it("an edited start overrides meals logged between it and the edit", () => {
    const t = walk([at("2026-12-09", "13:00"), at("2026-12-09", "21:30")], at("2026-12-10", "08:00"), [
      { kind: "start", at: at("2026-12-09", "19:00"), setAt: at("2026-12-10", "07:00") },
    ]);
    expect(t.current).toEqual({ startAt: at("2026-12-09", "19:00"), source: "manual" });
  });

  it("start now closes the window; ending without a running fast does nothing", () => {
    const t = walk([at("2026-12-10", "12:30")], at("2026-12-10", "18:30"), [{ kind: "start", at: at("2026-12-10", "18:00"), setAt: at("2026-12-10", "18:00") }]);
    expect(t.window).toBeNull();
    expect(t.current?.startAt).toBe(at("2026-12-10", "18:00"));
    expect(walk([], at("2026-12-10", "09:00"), [{ kind: "end", at: at("2026-12-10", "08:00"), setAt: at("2026-12-10", "08:00") }]).fasts).toEqual([]);
  });
});

describe("window times", () => {
  it("uses the usual opening time when set", () => {
    expect(windowOpensFor(at("2026-12-09", "20:15"), "16:8", "12:30", TZ)).toBe(at("2026-12-10", "12:30"));
    expect(windowOpensFor(at("2026-12-09", "20:15"), "16:8", null, TZ)).toBe(at("2026-12-10", "12:15"));
    expect(windowCloseAt(at("2026-12-10", "13:10"), "16:8", "12:30", TZ)).toBe(at("2026-12-10", "20:30"));
    expect(windowCloseAt(at("2026-12-10", "10:00"), "16:8", "12:30", TZ)).toBe(at("2026-12-10", "18:00"));
  });
});

describe("fastingDisplay", () => {
  const v = { phase: "fasting" as const, startAt: at("2026-12-09", "20:00"), closesAt: null, fastHours: 16 };
  it("fasting, plan reached, and stops counting at 20 h", () => {
    expect(fastingDisplay(v, Date.parse(at("2026-12-10", "10:20"))).state).toBe("fasting");
    expect(fastingDisplay(v, Date.parse(at("2026-12-10", "10:20"))).elapsedMin).toBe(14 * 60 + 20);
    expect(fastingDisplay(v, Date.parse(at("2026-12-10", "12:00"))).state).toBe("reached");
    const cap = fastingDisplay(v, Date.parse(at("2026-12-10", "18:00")));
    expect(cap).toMatchObject({ state: "cap", elapsedMin: 20 * 60, progress: 1 });
    expect(fastingDisplay(v, Date.parse(at("2026-12-10", "20:30"))).state).toBe("unknown");
  });
  it("a window that has closed asks for a refresh", () => {
    const w = { phase: "window" as const, startAt: null, closesAt: at("2026-12-10", "20:30"), fastHours: 16 };
    expect(fastingDisplay(w, Date.parse(at("2026-12-10", "20:00"))).state).toBe("window");
    expect(fastingDisplay(w, Date.parse(at("2026-12-10", "20:31"))).state).toBe("stale");
  });
});

describe("hits, coach and view", () => {
  it("a day is a window hit when a fast that reached the plan ended on it", () => {
    const t = walk([at("2026-12-08", "20:00"), at("2026-12-09", "10:00"), at("2026-12-09", "17:00"), at("2026-12-10", "09:30")], at("2026-12-10", "10:00"));
    expect([...windowHitDates(t.fasts, "16:8", TZ)]).toEqual(["2026-12-10"]);
    expect(fastedToday(t, "16:8", new Date(at("2026-12-10", "10:00")), TZ)).toBe(true);
    expect(fastedToday(t, "18:6", new Date(at("2026-12-10", "10:00")), TZ)).toBe(false);
  });

  it("protein tip is about a quarter of the target", () => {
    expect(proteinTip(160)).toEqual({ lo: 40, hi: 50 });
    expect(proteinTip(120)).toEqual({ lo: 30, hi: 40 });
    expect(proteinTip(null)).toEqual({ lo: 40, hi: 50 });
  });

  it("low intake needs 3 logged days under half the target", () => {
    expect(lowIntake([{ logged: true, eaten: 800 }, { logged: true, eaten: 900 }, { logged: true, eaten: 500 }], 2000)).toBe(true);
    expect(lowIntake([{ logged: true, eaten: 800 }, { logged: false, eaten: 0 }, { logged: true, eaten: 500 }], 2000)).toBe(false);
    expect(lowIntake([{ logged: true, eaten: 1200 }, { logged: true, eaten: 900 }, { logged: true, eaten: 500 }], 2000)).toBe(false);
  });

  it("builds today's view with the Monday recap", () => {
    // 2026-12-14 is a Monday.
    const entries = [meal("2026-12-12", "20:00"), meal("2026-12-13", "12:30"), meal("2026-12-13", "20:00")];
    const view = buildFastingView({
      settings: { plan: "16:8", windowOpensAt: "12:30" },
      entries,
      events: [],
      now: new Date(at("2026-12-14", "10:20")),
      timezone: TZ,
      target: 2000,
      proteinTarget: 160,
    });
    expect(view).toMatchObject({ phase: "fasting", startAt: at("2026-12-13", "20:00"), opensAt: at("2026-12-14", "12:30"), lastWeekHit: 1, last7Hit: 1, lowIntake: false });
    const tue = buildFastingView({ settings: { plan: "16:8", windowOpensAt: null }, entries: [], events: [], now: new Date(at("2026-12-15", "10:00")), timezone: TZ, target: 2000, proteinTarget: null });
    expect(tue).toMatchObject({ phase: "unknown", startAt: null, lastWeekHit: null });
  });
});

describe("13:11 and Daily fast", () => {
  it("resolve to fasting:eating hours; Daily uses the member's hours and the rest of the day", () => {
    expect(fastingRatio({ plan: "13:11" })).toBe("13:11");
    expect(fastingRatio({ plan: "daily", dailyHours: 18 })).toBe("18:6");
    expect(fastingRatio({ plan: "daily" })).toBe("16:8");
    expect(hitDayOf("daily")).toBe("start");
    expect(hitDayOf("16:8")).toBe("end");
  });

  it("a Daily fast counts for the day it started; fixed plans keep the day it ended", () => {
    const t = walkFasts({ meals: [at("2026-12-09", "20:00"), at("2026-12-10", "14:30")], events: [], plan: "18:6", windowOpensAt: null, timezone: TZ, now: new Date(at("2026-12-10", "15:00")) });
    expect([...windowHitDates(t.fasts, "18:6", TZ, "start")]).toEqual(["2026-12-09"]);
    expect([...windowHitDates(t.fasts, "18:6", TZ)]).toEqual(["2026-12-10"]);
    expect(fastedToday(t, "18:6", new Date(at("2026-12-10", "15:00")), TZ, "start")).toBe(false);
  });

  it("builds the view with the Daily hours", () => {
    const view = buildFastingView({
      settings: { plan: "daily", dailyHours: 18, windowOpensAt: null },
      entries: [meal("2026-12-09", "20:00"), meal("2026-12-10", "14:30")],
      events: [],
      now: new Date(at("2026-12-10", "15:00")),
      timezone: TZ,
      target: 2000,
      proteinTarget: null,
    });
    expect(view).toMatchObject({ plan: "daily", fastHours: 18, eatHours: 6, phase: "window", last7Hit: 1 });
  });
});
