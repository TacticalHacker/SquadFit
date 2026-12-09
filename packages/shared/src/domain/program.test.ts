import { describe, expect, it } from "vitest";
import { addDays } from "./day";
import {
  canJoin,
  clearTarget,
  dayResult,
  defaultClearDays,
  programGoalProgress,
  joinDateFor,
  joinUntil,
  lockedProgramChanges,
  memberWindow,
  mergeCounted,
  milestoneChanges,
  openChecks,
  programHint,
  programStatus,
  programWeeks,
  sessionTrend,
  validateProgram,
  weekSummary,
  type DayFacts,
  type Program,
  type ProgramChecks,
} from "./program";

const LEAN: ProgramChecks = { meals: { min: 2 }, moved: true };

const program = (over: Partial<Program> = {}): Program => ({
  programId: "pg-20261207-abc123",
  squadId: "global",
  name: "30-Day Lean Cut",
  pitch: "Two meals, move daily.",
  startDate: "2026-12-14",
  lengthDays: 30,
  checks: LEAN,
  clearDays: 20,
  sections: [{ title: "Meals", body: "1 carb + 1 protein + veg" }],
  weekFocus: ["Set the routine"],
  suggestedTargets: null,
  publishedAt: "2026-12-07T00:00:00.000Z",
  createdBy: "admin",
  createdAt: "2026-12-07T00:00:00.000Z",
  updatedBy: "admin",
  updatedAt: "2026-12-07T00:00:00.000Z",
  ...over,
});

const facts = (over: Partial<DayFacts> = {}): DayFacts => ({
  mealsLogged: 0,
  workoutDay: false,
  steps: null,
  stepGoal: 8000,
  protein: 0,
  proteinTarget: null,
  ...over,
});

describe("programStatus", () => {
  const p = program();
  it("follows the squad calendar", () => {
    expect(programStatus(p, "2026-12-13")).toBe("upcoming");
    expect(programStatus(p, "2026-12-14")).toBe("live");
    expect(programStatus(p, "2027-01-12")).toBe("live"); // S + L − 1
    expect(programStatus(p, "2027-01-13")).toBe("settling");
    expect(programStatus(p, "2027-01-14")).toBe("settling");
    expect(programStatus(p, "2027-01-15")).toBe("ended");
  });
  it("draft and cancelled win", () => {
    const { publishedAt: _, ...draft } = p;
    expect(programStatus(draft, "2026-12-20")).toBe("draft");
    expect(programStatus(program({ cancelledAt: "2026-12-15T00:00:00.000Z" }), "2026-12-20")).toBe("cancelled");
  });
});

describe("windows and targets", () => {
  it("scales the clear target to the days left (worked example 4)", () => {
    const p = program();
    expect(memberWindow("2026-12-14", p).days).toBe(30);
    expect(clearTarget(20, 30, 30)).toBe(20);
    const late = memberWindow("2026-12-18", p); // day 5
    expect(late.days).toBe(26);
    expect(clearTarget(20, late.days, 30)).toBe(18);
  });
  it("defaults to two thirds rounded up", () => {
    expect(defaultClearDays(30)).toBe(20);
    expect(defaultClearDays(7)).toBe(5);
  });
  it("joining closes after day 7", () => {
    expect(joinUntil(program())).toBe("2026-12-20");
  });
  it("stores the start for an early join, today for a late one, and repairs a join date the start moved past", () => {
    expect(joinDateFor("2026-12-14", "2026-12-10")).toBe("2026-12-14");
    expect(joinDateFor("2026-12-14", "2026-12-18")).toBe("2026-12-18");
    // A rejoin keeps the first join date...
    expect(joinDateFor("2026-12-14", "2026-12-20", "2026-12-16")).toBe("2026-12-16");
    // ...unless the start moved earlier after joining: joined for 16 Dec, the start became 9 Dec, today is the 9th.
    expect(joinDateFor("2026-12-09", "2026-12-09", "2026-12-16")).toBe("2026-12-09");
  });
});

describe("dayResult (Lean Cut: 2 meals + moved)", () => {
  it("lunch + dinner + a workout counts (example 1)", () => {
    expect(dayResult(LEAN, facts({ mealsLogged: 2, workoutDay: true })).counts).toBe(true);
  });
  it("3 meals and short of the step goal doesn't (example 2)", () => {
    const f = facts({ mealsLogged: 3, steps: 6200 });
    expect(dayResult(LEAN, f).counts).toBe(false);
    expect(openChecks(LEAN, f)).toEqual({ open: ["moved"], mealsNeeded: 0 });
  });
  it("the step goal counts as moving", () => {
    expect(dayResult(LEAN, facts({ mealsLogged: 2, steps: 8000 })).counts).toBe(true);
  });
  it("meals only never counts (example 6)", () => {
    expect(dayResult(LEAN, facts({ mealsLogged: 5 })).counts).toBe(false);
  });
  it("calories are not an input: identical facts give identical results", () => {
    const a = dayResult(LEAN, facts({ mealsLogged: 2, workoutDay: true }));
    const b = dayResult(LEAN, facts({ mealsLogged: 2, workoutDay: true }));
    expect(a).toEqual(b);
  });
  it("protein needs a confirmed target", () => {
    const c: ProgramChecks = { protein: true };
    expect(dayResult(c, facts({ protein: 200 })).counts).toBe(false);
    expect(dayResult(c, facts({ protein: 150, proteinTarget: 150 })).counts).toBe(true);
    expect(dayResult(c, facts({ protein: 149, proteinTarget: 150 })).counts).toBe(false);
  });
  it("a steps check fails without synced steps", () => {
    const c: ProgramChecks = { steps: { min: 10000 } };
    expect(dayResult(c, facts()).counts).toBe(false);
    expect(dayResult(c, facts({ steps: 10000 })).counts).toBe(true);
  });
  it("lists what's still open today", () => {
    expect(openChecks(LEAN, facts({ mealsLogged: 1 }))).toEqual({ open: ["meals", "moved"], mealsNeeded: 1 });
    expect(openChecks(LEAN, facts({ mealsLogged: 2, workoutDay: true }))).toEqual({ open: [], mealsNeeded: 0 });
  });
});

describe("mergeCounted", () => {
  it("replaces only the dates that were recomputed (example 3)", () => {
    const prev = ["2026-12-14", "2026-12-15"];
    const fresh = new Map([
      ["2026-12-15", false],
      ["2026-12-17", true],
    ]);
    expect(mergeCounted(prev, fresh)).toEqual(["2026-12-14", "2026-12-17"]);
  });
});

describe("milestoneChanges", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => addDays("2026-12-14", i));
  it("records 7 and 14 and wants their feed items", () => {
    const r = milestoneChanges({ milestones: {}, clearedAt: null }, days(14), 20, 30);
    expect(r.milestones).toEqual({ d7: "2026-12-20", d14: "2026-12-27" });
    expect(r.clearedAt).toBeNull();
    expect(r.feed).toEqual({ d7: true, d14: true, cleared: false });
  });
  it("cleared is kept after a removal (example 5); the 7 sticker too", () => {
    const first = milestoneChanges({ milestones: {}, clearedAt: null }, days(20), 20, 30);
    expect(first.clearedAt).toBe("2027-01-02");
    const after = milestoneChanges(first, days(19), 20, 30);
    expect(after.clearedAt).toBe("2027-01-02");
    expect(after.feed.cleared).toBe(true);
  });
  it("drops a 7-day moment that stopped being true before cleared, keeping the sticker", () => {
    const first = milestoneChanges({ milestones: {}, clearedAt: null }, days(7), 20, 30);
    const after = milestoneChanges(first, days(6), 20, 30);
    expect(after.milestones.d7).toBe("2026-12-20");
    expect(after.feed.d7).toBe(false);
  });
  it("skips the 14 milestone on short programs", () => {
    expect(milestoneChanges({ milestones: {}, clearedAt: null }, days(10), 9, 10).feed.d14).toBe(false);
  });
});

describe("validateProgram and locks", () => {
  const today = "2026-12-07";
  it("accepts the Lean Cut", () => {
    expect(validateProgram(program(), [], today, false)).toEqual([]);
  });
  it("rejects bad dates and clear days", () => {
    const fields = validateProgram(program({ startDate: "2026-12-06", clearDays: 10 }), [], today, false).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["startDate", "clearDays"]));
    expect(validateProgram(program({ startDate: "2027-03-08" }), [], today, false).map((i) => i.field)).toContain("startDate");
    expect(validateProgram(program({ weekFocus: ["a", "b", "c", "d", "e", "f"] }), [], today, false).map((i) => i.field)).toContain("weekFocus");
  });
  it("publishing rejects an overlap and a 4th upcoming", () => {
    const other = program({ programId: "pg-other", startDate: "2027-01-01" });
    expect(validateProgram(program(), [other], today, true).map((i) => i.field)).toContain("startDate");
    const queued = [0, 1, 2].map((i) => program({ programId: `pg-${i}`, startDate: `2027-0${2 + i}-01`, lengthDays: 7 }));
    expect(validateProgram(program(), queued, today, true).map((i) => i.field)).toContain("publish");
    const { publishedAt: _p, ...unpublished } = other;
    expect(validateProgram(program(), [unpublished], today, true)).toEqual([]);
  });
  it("locks the rules once live", () => {
    const p = program();
    expect(lockedProgramChanges(p, { ...p, name: "New name" }, "live")).toEqual([]);
    expect(lockedProgramChanges(p, { ...p, clearDays: 18 }, "live").map((i) => i.field)).toEqual(["clearDays"]);
    expect(lockedProgramChanges(p, { ...p, name: "x" }, "ended").map((i) => i.field)).toEqual(["status"]);
    expect(lockedProgramChanges(p, { ...p, clearDays: 18 }, "upcoming")).toEqual([]);
  });
});

describe("canJoin", () => {
  const p = program();
  it("open from upcoming to day 7", () => {
    expect(canJoin(p, "2026-12-10", [])).toBe("ok");
    expect(canJoin(p, "2026-12-20", [])).toBe("ok");
    expect(canJoin(p, "2026-12-21", [])).toBe("JOIN_CLOSED");
    expect(canJoin(program({ cancelledAt: "x" }), "2026-12-10", [])).toBe("JOIN_CLOSED");
  });
  it("one program at a time", () => {
    const other = program({ programId: "pg-other", startDate: "2027-02-01" });
    expect(canJoin(p, "2026-12-10", [{ program: other, left: false }])).toBe("IN_PROGRAM");
    expect(canJoin(p, "2026-12-10", [{ program: other, left: true }])).toBe("ok");
    expect(canJoin(p, "2026-12-10", [{ program: p, left: false }])).toBe("ok"); // idempotent
  });
});

describe("weeks, summaries and hints", () => {
  const p = program();
  it("splits into program weeks with a partial last week", () => {
    const w = programWeeks(p);
    expect(w).toHaveLength(5);
    expect(w[0]).toEqual({ week: 1, from: "2026-12-14", to: "2026-12-20" });
    expect(w[4]).toEqual({ week: 5, from: "2027-01-11", to: "2027-01-12" });
  });
  it("summarises a week with the weight change between 7-day averages", () => {
    const weighIns = [
      { date: "2026-12-13", weightKg: 101 },
      { date: "2026-12-20", weightKg: 99.8 },
    ];
    const s = weekSummary({ week: { week: 1, from: "2026-12-14", to: "2026-12-20" }, windowFrom: "2026-12-14", counted: ["2026-12-14", "2026-12-16"], weighIns, sessions: [], proteinDays: null });
    expect(s).toMatchObject({ counted: 2, days: 7, liftsImproved: 0, proteinDays: null, weightChangeKg: -1.2, hint: "quick_loss" });
  });
  it("omits the weight change without weigh-ins in both weeks", () => {
    const s = weekSummary({ week: { week: 1, from: "2026-12-14", to: "2026-12-20" }, windowFrom: "2026-12-18", counted: [], weighIns: [{ date: "2026-12-20", weightKg: 99 }], sessions: [], proteinDays: 3 });
    expect(s.weightChangeKg).toBeNull();
    expect(s.days).toBe(3);
    expect(s.proteinDays).toBe(3);
  });
  it("goal progress from the baseline before joining, else the first weigh-in", () => {
    const w = [
      { date: "2026-12-12", weightKg: 101 },
      { date: "2026-12-30", weightKg: 99.6 },
    ];
    expect(programGoalProgress({ type: "lose", kg: 3 }, "2026-12-14", w, "2026-12-30")).toEqual({ type: "lose", kg: 3, changeKg: -1.4 });
    expect(programGoalProgress({ type: "lose", kg: 3 }, "2026-12-20", [{ date: "2026-12-22", weightKg: 100 }], "2026-12-22")).toEqual({ type: "lose", kg: 3, changeKg: 0 });
    expect(programGoalProgress({ type: "habit" }, "2026-12-14", w, "2026-12-30")).toBeNull();
  });
  it("flags declining sessions and suggests recovery", () => {
    const set = (weightKg: number) => [{ reps: 5, weightKg, completed: true }];
    const e = (date: string, id: string, kg: number) => ({ date, workoutId: id, name: id, kind: "gym" as const, exerciseKind: "strength" as const, sets: set(kg) });
    const sessions = sessionTrend([e("2026-12-01", "gx-bench", 80), e("2026-12-15", "gx-bench", 75), e("2026-12-16", "gx-squat", 100), e("2026-12-18", "gx-squat", 95), e("2026-12-20", "gx-bench", 75), e("2026-12-21", "gx-squat", 95)]);
    expect(sessions.filter((s) => s.declined)).toHaveLength(2);
    expect(programHint(null, sessions, "2026-12-27")).toBe("recovery");
    expect(programHint(-1.1, sessions, "2026-12-27")).toBe("quick_loss");
    expect(programHint(-0.5, [], "2026-12-27")).toBeNull();
  });
});
