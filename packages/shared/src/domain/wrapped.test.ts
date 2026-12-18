import { describe, expect, it } from "vitest";
import { addDays } from "./day";
import type { MuscleGroup } from "./gym";
import { buildRace, isWrappedOpen, pickRoasts, raceCaptions, raceLanes, roastFacts, shareDots, wrappedPeriod, yourRace, type RoastEntry } from "./wrapped";

describe("isWrappedOpen", () => {
  it("opens on 30 Dec and closes after 31 Jan (squad dates)", () => {
    expect(isWrappedOpen("2026-12-29")).toBe(false);
    expect(isWrappedOpen("2026-12-30")).toBe(true);
    expect(isWrappedOpen("2027-01-31")).toBe(true);
    expect(isWrappedOpen("2027-02-01")).toBe(false);
  });

  it("can move only the opening date (dev stage)", () => {
    expect(isWrappedOpen("2026-12-17", "2026-12-18")).toBe(false);
    expect(isWrappedOpen("2026-12-18", "2026-12-18")).toBe(true);
    expect(isWrappedOpen("2027-02-01", "2026-12-18")).toBe(false);
  });
});

describe("wrappedPeriod", () => {
  it("runs from the Monday of the earliest visible first workout to 27 Dec", () => {
    const p = wrappedPeriod(["2026-12-02", "2026-11-18", null], "2026-11-09");
    expect([p.start, p.end]).toEqual(["2026-11-16", "2026-12-27"]);
    expect(p.weeks).toHaveLength(6);
    expect(p.weeks[0]).toEqual({ start: "2026-11-16", end: "2026-11-22" });
    expect(p.weeks.at(-1)).toEqual({ start: "2026-12-21", end: "2026-12-27" });
  });

  it("falls back to the caller's first workout, and is empty when nobody trained", () => {
    expect(wrappedPeriod([null], "2026-12-02").start).toBe("2026-11-30");
    expect(wrappedPeriod([], null).weeks).toEqual([]);
  });

  it("never starts before the week of 1 Jan 2026, and is empty after the period ends", () => {
    expect(wrappedPeriod(["2025-03-01"], null).start).toBe("2025-12-29");
    expect(wrappedPeriod(["2026-12-28"], null).weeks).toEqual([]);
  });
});

const runner = (userId: string, weekly: number[]) => ({ userId, name: userId, weekly });

describe("buildRace", () => {
  it("keeps running totals and competition places, and crowns every tied leader", () => {
    const race = buildRace([runner("a", [3, 4, 5, 3, 2, 4]), runner("b", [4, 4, 4, 4, 4, 4]), runner("c", [0, 0, 0, 0, 0, 1])]);
    expect(race.weeks.map((w) => w.totals.a)).toEqual([3, 7, 12, 15, 17, 21]);
    expect(race.weeks[2]!.places).toEqual({ a: 1, b: 1, c: 3 });
    expect(race.weeks[2]!.leaders).toEqual(["a", "b"]);
    expect(race.runners.map((r) => [r.userId, r.total, r.place])).toEqual([["b", 24, 1], ["a", 21, 2], ["c", 1, 3]]);
  });

  it("counts a lead change only when one runner newly leads alone, never in week 1", () => {
    const race = buildRace([runner("a", [3, 3, 0, 0]), runner("b", [1, 1, 5, 0])]);
    expect(race.weeks.map((w) => w.leadChange)).toEqual([false, false, true, false]);
    expect(race.leadChanges).toBe(1);

    const caughtUp = buildRace([runner("a", [3, 0]), runner("b", [1, 2])]);
    expect(caughtUp.weeks[1]!.leaders).toEqual(["a", "b"]);
    expect(caughtUp.leadChanges).toBe(0);
  });
});

describe("raceCaptions", () => {
  const captions = (runners: ReturnType<typeof runner>[], viewer = "x") => raceCaptions(buildRace(runners), viewer);

  it("opens with the leader, or the shared lead, of week 1", () => {
    expect(captions([runner("a", [3, 0]), runner("b", [4, 0])])[0]).toEqual({ kind: "start", who: ["b"], days: 4 });
    expect(captions([runner("a", [3, 0]), runner("b", [3, 1])])[0]).toEqual({ kind: "startTie", who: ["a", "b"] });
  });

  it("closes with the winner and where you finished", () => {
    const race = [runner("a", [3, 4, 5, 3, 2, 4]), runner("b", [4, 4, 4, 4, 4, 4])];
    expect(captions(race, "a").at(-1)).toEqual({ kind: "final", who: ["b"], days: 24, you: { place: 2, behind: 3 } });
    expect(captions(race, "b").at(-1)).toEqual({ kind: "finalYou", days: 24, ahead: 3, second: "a" });
    expect(captions(race).at(-1)).toEqual({ kind: "final", who: ["b"], days: 24, you: null });
    expect(captions([runner("a", [2, 1]), runner("b", [1, 2])]).at(-1)).toEqual({ kind: "finalTie", who: ["a", "b"], days: 3 });
  });

  it("calls a new sole leader, and whether they keep it", () => {
    expect(captions([runner("a", [3, 0, 0, 0]), runner("b", [1, 0, 5, 0])])[2]).toEqual({
      kind: "leadChange",
      who: ["b"],
      week: 3,
      neverBack: true,
    });
    expect(captions([runner("a", [3, 0, 0, 5]), runner("b", [1, 0, 5, 0])])[2]).toMatchObject({ kind: "leadChange", neverBack: false });
  });

  it("says the leader holds on, naming up to three tied right behind", () => {
    expect(captions([runner("a", [5, 0, 0]), runner("b", [2, 0, 0]), runner("c", [2, 0, 0])])[1]).toEqual({
      kind: "holds",
      who: ["a"],
      tiedBehind: ["b", "c"],
      pack: false,
    });
    const five = [runner("a", [5, 0, 0]), ...["b", "c", "d", "e"].map((id) => runner(id, [1, 0, 0]))];
    expect(captions(five)[1]).toEqual({ kind: "holds", who: ["a"], tiedBehind: [], pack: true });
    expect(captions([runner("a", [5, 0, 0]), runner("b", [2, 0, 0])])[1]).toMatchObject({ kind: "holds", tiedBehind: [], pack: false });
  });

  it("with a shared lead, praises a new best week of 5+ days, else names the leaders", () => {
    expect(captions([runner("a", [3, 5, 0]), runner("b", [5, 3, 0])])[1]).toEqual({ kind: "bestWeek", who: ["a"], days: 5 });
    expect(captions([runner("a", [3, 4, 0]), runner("b", [4, 3, 0])])[1]).toEqual({ kind: "shared", who: ["a", "b"] });
    // a's 6 is this week's most, but not their best yet (they had 6 before).
    expect(captions([runner("a", [6, 6, 0]), runner("b", [7, 5, 0])])[1]).toEqual({ kind: "shared", who: ["a", "b"] });
  });
});

describe("yourRace", () => {
  const race = buildRace([runner("swathi", [4, 4, 4]), runner("you", [3, 3, 3]), runner("amit", [1, 1, 1])]);

  it("gives place, total, the gap to the runners above, and place and leaders per week", () => {
    expect(yourRace(race, "you")).toEqual({
      place: 2,
      of: 3,
      total: 9,
      gap: { kind: "behind", ids: ["swathi"], others: 0, days: 3 },
      placeByWeek: [2, 2, 2],
      leadersByWeek: [["swathi"], ["swathi"], ["swathi"]],
      comeback: null,
    });
    expect(yourRace(race, "x")).toBeNull();
  });

  it("words a win and a shared win, and names at most two runners above", () => {
    expect(yourRace(race, "swathi")!.gap).toEqual({ kind: "wonBy", days: 3 });
    expect(yourRace(buildRace([runner("a", [3]), runner("b", [3])]), "a")!.gap).toEqual({ kind: "tiedWin" });
    const crowd = buildRace([runner("a", [5]), runner("b", [5]), runner("c", [5]), runner("you", [1])]);
    expect(yourRace(crowd, "you")!.gap).toEqual({ kind: "behind", ids: ["a", "b"], others: 1, days: 4 });
  });

  it("names the biggest climb of 2+ places, ties to the better finish", () => {
    const five = buildRace([runner("a", [5, 3]), runner("b", [4, 3]), runner("c", [3, 1]), runner("d", [2, 1]), runner("meera", [1, 3])]);
    expect(yourRace(five, "a")!.comeback).toEqual({ id: "meera", from: 5, to: 3 });
    const oneUp = buildRace([runner("a", [3, 0]), runner("b", [2, 2])]);
    expect(yourRace(oneUp, "a")!.comeback).toBeNull();
    const equal = buildRace([runner("a", [7, 0]), runner("b", [6, 0]), runner("c", [5, 0]), runner("d", [2, 7]), runner("e", [1, 7])]);
    expect(yourRace(equal, "a")!.comeback).toEqual({ id: "d", from: 4, to: 1 });
  });
});

describe("raceLanes", () => {
  const ten = buildRace(Array.from({ length: 10 }, (_, i) => runner(`r${i}`, [10 - i])));

  it("puts you first, then the finishing order, scaled to the best total", () => {
    expect(raceLanes(ten, "r3")).toEqual({ ids: ["r3", "r0", "r1", "r2", "r4", "r5", "r6", "r7"], viewerPlace: null, scaleMax: 10 });
    expect(raceLanes(ten, "x").ids).toHaveLength(8);
  });

  it("shows the top seven plus you when you are further down", () => {
    expect(raceLanes(ten, "r8")).toEqual({ ids: ["r8", "r0", "r1", "r2", "r3", "r4", "r5", "r6"], viewerPlace: 9, scaleMax: 10 });
  });
});

// ---------------------------------------------------------------- Roasts

const set = (completed = true, reps = 8, doneAt?: string) => ({ reps, weightKg: 50, completed, ...(doneAt ? { doneAt } : {}) });
const gym = (date: string, muscleGroup: MuscleGroup, sets = [set()], workoutId = `gc-${muscleGroup}`, name = workoutId): RoastEntry => ({
  date,
  workoutId,
  name,
  kind: "gym",
  exerciseKind: "strength",
  muscleGroup,
  sets,
});
const activity = (date: string): RoastEntry => ({ date, workoutId: "w-run", name: "Run" });

const monday = "2026-10-05"; // 12 weeks to 27 Dec
const weeks = wrappedPeriod([monday], null).weeks;
const run = (n: number, from = monday) => Array.from({ length: n }, (_, i) => addDays(from, i));
/** `weekday` 0 = Monday, in each of the given weeks. */
const on = (weekday: number, indexes: number[]) => indexes.map((i) => activity(addDays(monday, i * 7 + weekday)));
const facts = (entries: RoastEntry[], timezone = "Asia/Kolkata", today = "2026-12-30") => roastFacts({ entries, timezone, today, weeks });
const roasts = (entries: RoastEntry[], timezone?: string, today?: string) => pickRoasts(facts(entries, timezone, today));
const roast = (id: string, entries: RoastEntry[], timezone?: string, today?: string) =>
  roasts(entries, timezone, today).find((r) => r.id === id) ?? null;

describe("roasts: leg-day", () => {
  const split = (legs: number, chestBack: number) => [
    ...run(chestBack).map((d, i) => gym(d, i % 2 ? "back" : "chest")),
    ...run(legs, addDays(monday, 42)).map((d) => gym(d, "legs")),
  ];

  it("fires when leg days are at most a third of 6 or more chest and back days", () => {
    expect(roast("leg-day", split(4, 19))).toEqual({ id: "leg-day", legDays: 4, chestBackDays: 19, weeks: 12 });
    expect(roast("leg-day", split(6, 18))).not.toBeNull();
    expect(roast("leg-day", split(7, 19))).toBeNull();
    expect(roast("leg-day", split(1, 5))).toBeNull();
  });

  it("counts a day on both sides, from counted sets and primary muscles only", () => {
    const entries: RoastEntry[] = [
      ...run(6).map((d) => gym(d, "chest")),
      gym(monday, "legs"),
      gym(addDays(monday, 1), "legs", [set(false)]),
      gym(addDays(monday, 2), "legs", [set(true, 0)]),
      gym(addDays(monday, 3), "core", [set()], "gx-back-extension"),
      // No stored muscle group and not in the table: not guessed.
      { date: addDays(monday, 4), workoutId: "gc-old", name: "Old", kind: "gym", exerciseKind: "strength", sets: [set()] },
      // The built-in table wins over the stored group.
      gym(addDays(monday, 5), "chest", [set()], "gx-barbell-squat"),
    ];
    expect(facts(entries)).toMatchObject({ legDays: 2, chestBackDays: 6 });
  });
});

describe("roasts: missing-weekday", () => {
  const six = [0, 1, 2, 3, 4, 5];

  it("names an empty weekday and the two busiest ones", () => {
    expect(roast("missing-weekday", [...on(5, six), ...on(0, [0, 1, 2, 3, 4])])).toEqual({
      id: "missing-weekday",
      weekday: 6,
      top: [{ weekday: 5, days: 6 }, { weekday: 0, days: 5 }],
    });
  });

  it("needs 4 trained weeks and two other weekdays with 3 or more", () => {
    expect(roast("missing-weekday", [...on(5, [0, 1, 2]), ...on(0, [0, 1, 2])])).toBeNull();
    expect(roast("missing-weekday", [...on(5, six), ...on(0, [0, 1])])).toBeNull();
  });

  it("picks Sunday, then Saturday, then Monday to Friday", () => {
    const busy = [...on(1, six), ...on(3, six)];
    expect(roast("missing-weekday", [...busy, ...on(6, six)])).toMatchObject({ weekday: 5 });
    expect(roast("missing-weekday", [...busy, ...on(6, six), ...on(5, six)])).toMatchObject({ weekday: 0 });
  });
});

describe("roasts: unticked", () => {
  const left = (date: string, n: number) => gym(date, "chest", Array.from({ length: n }, () => set(false)));

  it("counts sets left unticked on days that can no longer be edited, 5 or more", () => {
    const entries = [left("2026-12-01", 9), left("2026-12-07", 4), left("2026-12-08", 4)];
    expect(roast("unticked", entries, "Asia/Kolkata", "2026-12-10")).toEqual({ id: "unticked", sets: 13, days: 2 });
    expect(roast("unticked", [left("2026-12-01", 4)])).toBeNull();
  });
});

describe("roasts: one-love", () => {
  const bench = (date: string, name = "Bench Press") => gym(date, "chest", [set()], "gx-bench-press", name);
  const pulldown = (date: string) => gym(date, "back", [set()], "gx-lat-pulldown", "Lat Pulldown");

  it("fires for one exercise on 8 or more days and at least 60% of gym days", () => {
    const entries = [
      ...run(14).map((d, i) => bench(d, i === 13 ? "Flat Bench" : "Bench Press")),
      ...run(5).map(pulldown),
      ...run(4, addDays(monday, 20)).map((d) => gym(d, "legs")),
    ].reverse();
    expect(roast("one-love", entries)).toEqual({
      id: "one-love",
      name: "Flat Bench",
      days: 14,
      gymDays: 18,
      next: { name: "Lat Pulldown", days: 5 },
    });
    expect(roast("one-love", run(8).map((d) => bench(d)))).toMatchObject({ days: 8, next: null });
    expect(roast("one-love", run(7).map((d) => bench(d)))).toBeNull();
    expect(roast("one-love", [...run(8).map((d) => bench(d)), ...run(6, addDays(monday, 20)).map(pulldown)])).toBeNull();
  });
});

describe("roasts: night-owl", () => {
  const late = (...doneAt: string[]) => [gym("2026-12-01", "chest", doneAt.map((at) => set(true, 8, at)))];

  it("fires from 22:30 to 03:59 in the member's timezone", () => {
    expect(roast("night-owl", late("2026-12-01T16:59:00.000Z"))).toBeNull(); // 22:29 IST
    expect(roast("night-owl", late("2026-12-01T17:00:00.000Z"))).toEqual({ id: "night-owl", time: "22:30" });
    expect(roast("night-owl", late("2026-12-01T22:29:00.000Z"))).toEqual({ id: "night-owl", time: "03:59" });
    expect(roast("night-owl", late("2026-12-01T22:30:00.000Z"))).toBeNull(); // 04:00 IST
    expect(roast("night-owl", late("2026-12-02T04:00:00.000Z"), "America/New_York")).toEqual({ id: "night-owl", time: "23:00" });
  });

  it("treats 00:15 as later than 23:50, and skips sets without a saved time", () => {
    expect(roast("night-owl", late("2026-12-01T18:45:00.000Z", "2026-12-01T18:20:00.000Z"))).toEqual({ id: "night-owl", time: "00:15" });
    expect(roast("night-owl", [gym("2026-12-01", "chest")])).toBeNull();
  });
});

describe("roasts: ghost-week and the pick", () => {
  it("takes the first week off between two training weeks", () => {
    expect(roast("ghost-week", on(0, [0, 1, 4, 6]))).toEqual({ id: "ghost-week", weekStart: addDays(monday, 14) });
    expect(roast("ghost-week", on(0, [3, 4]))).toBeNull();
  });

  it("keeps at most three, in priority order, or none", () => {
    const trained = [0, 1, 2, 3, 5, 6];
    const entries = trained.flatMap((i) => [0, 5].map((d) => gym(addDays(monday, i * 7 + d), "chest", [set()], "gx-bench-press")));
    expect(roasts(entries).map((r) => r.id)).toEqual(["leg-day", "missing-weekday", "one-love"]);
    expect(roasts([])).toEqual([]);
  });
});

describe("shareDots", () => {
  const race = (...totals: number[]) => buildRace(totals.map((days, i) => runner(`r${i}`, [days])));

  it("spaces finishing places evenly, last at 0 and first at 1, and marks you", () => {
    expect(shareDots(race(9, 5, 4, 1), "r2")).toEqual([
      { x: 0, isYou: false },
      { x: 1 / 3, isYou: true },
      { x: 2 / 3, isYou: false },
      { x: 1, isYou: false },
    ]);
  });

  it("gives tied runners one spot, and never depends on totals", () => {
    const tied = shareDots(race(5, 5, 1), "r1");
    expect(tied).toEqual([{ x: 0, isYou: false }, { x: 1, isYou: true }]);
    expect(shareDots(race(90, 90, 2), "r1")).toEqual(tied);
    expect(shareDots(race(3, 3), "r0")).toEqual([{ x: 1, isYou: true }]);
  });
});
