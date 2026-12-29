import { describe, expect, it } from "vitest";
import type { Raid } from "./raid";
import type { LiftStats, SquadStats } from "./squad";
import { buildRace } from "./wrapped";
import { ClosestRivalry, MemberYear, SquadLogbook, SquadRoles, SquadTogether, WrappedRaids, YourChapter, type RoleFacts } from "./wrapped-extras";

// Made-up figures only.
const period = { start: "2026-11-16", end: "2026-12-27" };

function lift(name: string, builtIn: boolean, dayBests: Record<string, number>, extra: Partial<LiftStats> = {}): LiftStats {
  return {
    name,
    builtIn,
    best: null,
    bestE1rm: null,
    prDays: [],
    dayBests: Object.fromEntries(Object.entries(dayBests).map(([d, e]) => [d, { weightKg: e, reps: 1, e1rm: e }])),
    monthBests: {},
    ...extra,
  };
}

function stats(partial: Partial<SquadStats>): SquadStats {
  return { squadId: "global", version: 1, builtAt: "", seededEventIds: [], firstWorkoutDate: "2026-11-16", weeks: {}, months: {}, lifts: {}, flags: [], badges: {}, ...partial };
}

const facts = (userId: string, f: Partial<RoleFacts>): RoleFacts => ({
  userId,
  streakDays: 0,
  jump: null,
  liftsImproved: 0,
  prs: 0,
  workoutDays: 1,
  weeksLed: 0,
  placesClimbed: 0,
  ...f,
});

describe("MemberYear", () => {
  it("counts PRs and improved sessions in the period, and the biggest built-in strength jump as a percent", () => {
    const year = new MemberYear(
      stats({
        lifts: {
          bench: lift("Bench Press", true, { "2026-11-17": 80, "2026-12-01": 88, "2026-12-15": 92 }, {
            prDays: [
              { date: "2026-11-10", weightKg: 1, reps: 1, e1rm: 1 },
              { date: "2026-12-15", weightKg: 1, reps: 1, e1rm: 1 },
            ],
            improvedDays: ["2026-12-01", "2026-12-15", "2026-12-28"],
          }),
          // A member's own exercise is never named to others, however big the jump.
          own: lift("My Secret Press", false, { "2026-11-17": 10, "2026-12-01": 50 }),
        },
      }),
      period,
      3,
    );
    expect(year.prs()).toBe(1);
    expect(year.liftsImproved()).toBe(2);
    expect(year.strengthJump()).toEqual({ pct: 15, lift: "Bench Press" });
  });

  it("needs two sessions of a lift in the period for a jump", () => {
    const year = new MemberYear(stats({ lifts: { squat: lift("Barbell Squat", true, { "2026-11-01": 60, "2026-12-01": 100 }) } }), period, 3);
    expect(year.strengthJump()).toBeNull();
  });
});

describe("SquadRoles", () => {
  it("gives every runner one role, each role to the best runner still without one", () => {
    const roles = new SquadRoles([
      facts("a", { streakDays: 28, workoutDays: 30, prs: 9 }),
      facts("b", { streakDays: 20, jump: { pct: 18, lift: "Bench Press" }, workoutDays: 27 }),
      facts("c", { liftsImproved: 4, workoutDays: 20 }),
      facts("d", { workoutDays: 12 }),
      facts("e", { workoutDays: 3 }),
    ]).assign();
    expect(roles.map((r) => [r.userId, r.role, r.value])).toEqual([
      ["a", "anchor", 28],
      ["b", "climber", 18],
      ["c", "improver", 4],
      ["d", "workhorse", 12],
      ["e", "regular", 3],
    ]);
    expect(roles[1]!.lift).toBe("Bench Press");
  });

  it("reads weeks led and places climbed from the race", () => {
    const race = buildRace([
      { userId: "a", name: "A", weekly: [1, 4] },
      { userId: "b", name: "B", weekly: [3, 1] },
    ]);
    expect(SquadRoles.raceFacts(race).get("a")).toEqual({ weeksLed: 1, placesClimbed: 1 });
    expect(SquadRoles.raceFacts(race).get("b")).toEqual({ weeksLed: 1, placesClimbed: 0 });
  });
});

describe("ClosestRivalry", () => {
  it("picks the neighbours with the smallest gap, then the most swaps", () => {
    const race = buildRace([
      { userId: "a", name: "A", weekly: [5, 5, 5] },
      { userId: "b", name: "B", weekly: [1, 5, 5] },
      { userId: "c", name: "C", weekly: [3, 1, 6] },
    ]);
    expect(new ClosestRivalry(race).pick()).toEqual({ a: "b", b: "c", gap: 1, swaps: 1 });
  });

  it("needs two runners who trained", () => {
    expect(new ClosestRivalry(buildRace([{ userId: "a", name: "A", weekly: [3] }])).pick()).toBeNull();
  });
});

describe("SquadTogether", () => {
  it("sums workout days and finds the busiest week and month", () => {
    const p = { ...period, weeks: [{ start: "2026-11-23", end: "2026-11-29" }, { start: "2026-11-30", end: "2026-12-06" }] };
    const race = buildRace([
      { userId: "a", name: "A", weekly: [3, 4] },
      { userId: "b", name: "B", weekly: [2, 5] },
    ]);
    const together = new SquadTogether({
      period: p,
      race,
      stats: [stats({ months: { "2026-11": { workoutDays: 9, liftsImproved: 0 }, "2026-12": { workoutDays: 10, liftsImproved: 0 } } }), undefined],
    });
    expect(together.workoutDays()).toBe(14);
    expect(together.busiestWeek()).toEqual({ index: 1, days: 9 });
    expect(together.busiestMonth()).toEqual({ month: "2026-12", workoutDays: 10 });
  });
});

describe("WrappedRaids", () => {
  const raid = (raidId: string, startsAt: string, endsAt: string, extra: Partial<Raid> = {}): Raid => ({
    raidId,
    squadId: "global",
    name: raidId,
    startsAt,
    endsAt,
    targetKg: 10_000,
    metric: "volume_kg",
    filter: null,
    capPct: 40,
    lateJoiners: true,
    showContributors: true,
    stickerId: "raid_cleared",
    draft: false,
    totalKg: 0,
    createdBy: "x",
    createdAt: "",
    updatedBy: "x",
    updatedAt: "",
    ...extra,
  });
  const now = new Date("2026-12-29T06:00:00Z");

  it("picks the biggest raid of the period, never a cancelled one, and the next raid coming up", () => {
    const raids = new WrappedRaids(
      [
        raid("won", "2026-11-30T00:00:00+05:30", "2026-12-07T00:00:00+05:30", { wonAt: "2026-12-05T10:00:00Z" }),
        raid("ended", "2026-12-14T00:00:00+05:30", "2026-12-21T00:00:00+05:30"),
        raid("cancelled", "2026-12-21T00:00:00+05:30", "2026-12-28T00:00:00+05:30", { cancelledAt: "2026-12-22T00:00:00Z" }),
        raid("january", "2027-01-05T00:00:00+05:30", "2027-01-12T00:00:00+05:30"),
      ],
      now,
    );
    const totals = new Map([["won", 12_000], ["ended", 9_000], ["cancelled", 50_000]]);
    expect(raids.biggest(period, totals)).toEqual({ name: "won", totalKg: 12_000, targetKg: 10_000, cleared: true });
    expect(raids.next()).toMatchObject({ name: "january", live: false });
  });
});

describe("YourChapter", () => {
  it("finds the heaviest ticked set in the period and the trained muscles", () => {
    const set = (weightKg: number, reps: number, completed = true) => ({ weightKg, reps, completed });
    const chapter = new YourChapter(new MemberYear(stats({}), period, 3), [
      { date: "2026-12-01", workoutId: "gx-barbell-squat", name: "Barbell Squat", kind: "gym", exerciseKind: "strength", sets: [set(100, 5), set(140, 1, false)] },
      { date: "2026-11-01", workoutId: "gx-deadlift", name: "Deadlift", kind: "gym", exerciseKind: "strength", sets: [set(160, 3)] },
    ], period).build();
    expect(chapter.biggestLift).toEqual({ name: "Barbell Squat", weightKg: 100, reps: 5, equipment: null, oneArm: false });
    expect(chapter.muscles[0]?.region).toBe("quads");
  });
});

describe("SquadLogbook", () => {
  it("counts logged exercises and activities, and names only built-in exercises", () => {
    const done = [{ weightKg: 40, reps: 8, completed: true }];
    const gym = (date: string, workoutId: string, name: string, sets = done) => ({ date, workoutId, name, kind: "gym" as const, exerciseKind: "strength" as const, sets });
    const book = new SquadLogbook(
      [
        {
          userId: "a",
          entries: [
            gym("2026-12-01", "gx-bench-press", "Bench Press"),
            gym("2026-12-03", "gx-bench-press", "Bench Press"),
            gym("2026-12-03", "gc-1", "My Secret Press"),
            gym("2026-12-03", "gc-1", "My Secret Press"),
            gym("2026-12-04", "gc-1", "My Secret Press"),
            gym("2026-12-05", "gx-deadlift", "Deadlift", [{ weightKg: 80, reps: 5, completed: false }]),
            { date: "2026-12-06", workoutId: "w-1", name: "Badminton" },
            gym("2026-11-01", "gx-bench-press", "Bench Press"),
          ],
        },
        { userId: "b", entries: [gym("2026-12-02", "gx-deadlift", "Deadlift")] },
      ],
      period,
    ).build();
    expect(book.runners).toEqual([
      { userId: "a", entries: 6, signature: { name: "Bench Press", count: 2 } },
      { userId: "b", entries: 1, signature: { name: "Deadlift", count: 1 } },
    ]);
    expect(book.total).toBe(7);
    expect(book.top).toEqual({ name: "Bench Press", count: 2 });
  });
});
