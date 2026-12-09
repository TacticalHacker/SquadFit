import { describe, expect, it } from "vitest";
import { buildHallOfFame, monthDates, type SquadBoardMember } from "../src/domain/boards";
import { buildMemberStats, type SquadEntry } from "../src/domain/squad";

const NOW = "2026-12-01T10:00:00.000Z";

const lift = (date: string, weightKg: number, id = "gx-bench-press"): SquadEntry => ({
  date,
  workoutId: id,
  name: id,
  kind: "gym",
  exerciseKind: "strength",
  sets: [{ weightKg, reps: 1, completed: true, equipment: id === "gx-pull-ups" ? "bodyweight" : "barbell" }],
});
const activity = (date: string): SquadEntry => ({ date, workoutId: "c-walk", name: "Walk" });

function member(userId: string, entries: SquadEntry[], today = "2026-12-01", extra: Partial<SquadBoardMember> = {}): SquadBoardMember {
  const { stats } = buildMemberStats(entries, null, { weeklyTarget: 1, today, nowIso: NOW });
  return { userId, displayName: userId, avatarUrl: null, today, weeklyTarget: 1, visible: true, stats, ...extra };
}
describe("monthDates", () => {
  it("runs from the 1st to today, and is empty when the member is still in the previous month", () => {
    expect(monthDates("2026-12", "2026-12-03")).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(monthDates("2026-11", "2026-12-03")).toHaveLength(30);
    expect(monthDates("2026-12", "2026-11-30")).toEqual([]);
  });
});

describe("hall of fame", () => {
  it("names the holder, value and date; earliest wins a tie; hidden members never hold a record", () => {
    const a = member("a", [lift("2026-11-02", 100), activity("2026-10-01"), activity("2026-10-02")]);
    const b = member("b", [lift("2026-11-09", 100), lift("2026-10-01", 50, "gx-deadlift")]);
    const c = member("c", [lift("2026-11-01", 300)], "2026-12-01", { visible: false });
    const records = buildHallOfFame({ members: [a, b, c], viewerId: "a", stepMonths: new Map([["b", { "2026-10": 9000 }]]) });
    const rec = (id: string) => records.find((r) => r.id === id)!;
    expect(rec("liftBench")).toMatchObject({ holderId: "a", value: 103.3, date: "2026-11-02" });
    expect(rec("liftDeadlift")).toMatchObject({ holderId: "b", value: 51.7 });
    expect(rec("monthWorkouts")).toMatchObject({ holderId: "a", value: 2, month: "2026-10" });
    expect(rec("monthSteps")).toMatchObject({ holderId: "b", value: 9000, month: "2026-10" });
    expect(rec("big3")).toMatchObject({ holderId: null });
  });

  it("records the biggest single-month PR jump", () => {
    const a = member("a", [lift("2026-09-01", 100), lift("2026-10-01", 110), lift("2026-11-01", 112)]);
    expect(buildHallOfFame({ members: [a], viewerId: "a", stepMonths: new Map() }).find((r) => r.id === "monthPrJump")).toMatchObject({
      holderId: "a",
      value: 10.4,
      month: "2026-10",
      liftName: "Bench Press",
    });
    expect(buildHallOfFame({ members: [a], viewerId: "a", stepMonths: new Map() }).find((r) => r.id === "monthImproved")).toMatchObject({ value: 1, month: "2026-10" });
  });
});
