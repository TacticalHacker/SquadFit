import { describe, expect, it } from "vitest";
import { pointsBefore, rankLeague, rivalPath, scoreWeek, titleStandings, type WeekFacts } from "./league";

const WS = "2026-11-30"; // Monday
const d = (i: number) => `2026-12-0${i}`.replace("2026-12-00", "2026-11-30"); // 0 = Mon 30 Nov, 1 = Tue 1 Dec …
const facts = (f: Partial<WeekFacts>): WeekFacts => ({ target: 3, streakAtStart: 0, workoutDays: [], prs: [], stepsDays: [], proteinDays: [], ...f });

describe("scoreWeek", () => {
  it("scores the spec's worked example (target 4): 125", () => {
    const f = facts({
      target: 4,
      workoutDays: [d(0), d(1), d(2), d(3)],
      prs: [{ date: d(0), exerciseId: "a" }, { date: d(1), exerciseId: "b" }, { date: d(2), exerciseId: "c" }],
      stepsDays: [d(0), d(1), d(2)],
    });
    expect(scoreWeek(f).total).toBe(125);
  });

  it("caps extra days at 2 and dates the target bonus on the day it is reached", () => {
    const { total, events } = scoreWeek(facts({ target: 3, workoutDays: [0, 1, 2, 3, 4, 5].map(d) }));
    expect(total).toBe(60 + 25 + 10);
    expect(events.find((e) => e.type === "target")!.date).toBe(d(2));
  });

  it("caps PRs at 3 a day and 6 a week", () => {
    const prs = [..."abcde"].map((x) => ({ date: d(0), exerciseId: x })).concat([..."fghij"].map((x) => ({ date: d(1), exerciseId: x })));
    const { events } = scoreWeek(facts({ workoutDays: [d(0), d(1)], prs: [...prs, { date: d(2), exerciseId: "k" }] }));
    expect(events.filter((e) => e.type === "pr")).toHaveLength(6);
  });

  it("gives the streak bonus only with a workout day, and 0 for an empty week", () => {
    expect(scoreWeek(facts({ streakAtStart: 16, target: 4, workoutDays: [d(0), d(1)] })).total).toBe(30);
    expect(scoreWeek(facts({ streakAtStart: 16 })).total).toBe(0);
  });
});

describe("pointsBefore", () => {
  it("is the week's points from days before the given date (the 00:00 baseline)", () => {
    const f = facts({ target: 2, workoutDays: [d(0), d(5)], prs: [{ date: d(5), exerciseId: "a" }] });
    expect(pointsBefore(f, d(5))).toBe(10);
    expect(scoreWeek(f).total).toBe(10 + 10 + 25 + 15);
  });
});

describe("rankLeague", () => {
  it("shares ranks on ties (earlier first), leaves 0 points unranked, and reports movement", () => {
    const r = rankLeague(
      [
        { userId: "a", points: 71, reachedAt: "2026-12-04T10:00:00Z", startPoints: 71 },
        { userId: "b", points: 71, reachedAt: "2026-12-03T10:00:00Z", startPoints: 40 },
        { userId: "c", points: 100, reachedAt: "2026-12-05T10:00:00Z", startPoints: 50 },
        { userId: "z", points: 0, reachedAt: "2026-12-01T10:00:00Z", startPoints: 0 },
      ],
      true,
    );
    expect(r.ranked.map((x) => [x.userId, x.rank, x.movement])).toEqual([
      ["c", 1, 1],
      ["b", 2, 1],
      ["a", 2, -1],
    ]);
    expect(r.notStarted).toEqual(["z"]);
  });
});

describe("rivalPath", () => {
  const base = { today: d(5), weekStart: WS, canSteps: true, canProtein: true };
  it("closes a 12-point gap with one workout and one PR", () => {
    const f = facts({ target: 4, workoutDays: [d(0), d(1), d(2), d(3)] }); // target already hit
    expect(rivalPath({ ...base, facts: f, gap: 12 })).toEqual([
      { type: "workout_day", count: 1, points: 15 },
    ]);
    const f2 = facts({ target: 3, workoutDays: [d(0), d(1), d(2), d(3), d(4)] }); // extra days used up
    expect(rivalPath({ ...base, today: d(6), facts: f2, gap: 12 })).toEqual([
      { type: "workout_day", count: 1, points: 10 },
      { type: "pr", count: 1, points: 15 },
    ]);
  });

  it("counts the target bonus a workout would trigger (3 days done, target 4 → +35)", () => {
    const f = facts({ target: 4, workoutDays: [d(0), d(1), d(4)] });
    expect(rivalPath({ ...base, facts: f, gap: 20 })).toEqual([{ type: "workout_day", count: 1, points: 35 }]);
  });

  it("returns null when nothing left this week can close the gap", () => {
    expect(rivalPath({ ...base, today: d(6), facts: facts({ workoutDays: [d(6)], prs: [] }), canSteps: false, canProtein: false, gap: 200 })).toBeNull();
  });
});

describe("titleStandings", () => {
  it("is hidden with fewer than 2 qualifying members", () => {
    expect(titleStandings([{ userId: "a", name: "A", value: 3 }, { userId: "b", name: "B", value: 0 }])).toBeNull();
    expect(titleStandings([{ userId: "a", name: "A", value: 3 }, { userId: "b", name: "B", value: 5 }])!.leader.userId).toBe("b");
  });
});
