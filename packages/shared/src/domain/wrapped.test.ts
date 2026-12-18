import { describe, expect, it } from "vitest";
import { buildRace, isWrappedOpen, raceCaptions, raceLanes, wrappedPeriod, yourRace } from "./wrapped";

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
