import { describe, expect, it } from "vitest";
import { handle as leagueGet } from "../src/handlers/squad-league-get";
import { handle as fameGet } from "../src/handlers/squad-hall-of-fame-get";
import { handle as feedGet } from "../src/handlers/squad-feed-get";
import { handle as dayGet } from "../src/handlers/squad-member-day-get";
import { handle as squadPut } from "../src/handlers/me-squad-put";
import { handle as targetsPut } from "../src/handlers/me-targets-put";
import { makeDeps, makeEvent, parse, seedProfile, validProfile } from "./fakes";
import { gymPut, sets } from "./gym-helpers";

// Clock 2026-11-11T10:00Z → Asia/Kolkata: Wednesday 11 Nov; squad month 2026-11.
async function setup() {
  const ctx = makeDeps();
  await seedProfile(ctx.profiles, "user-1", "Asia/Kolkata", "alice");
  await ctx.profiles.upsert("user-2", "bob", { ...validProfile, displayName: "Bob" }, "2026-01-02T00:00:00.000Z");
  return ctx;
}
type D = Awaited<ReturnType<typeof setup>>["deps"];
const boards = (d: D, sub: string) => leagueGet(makeEvent({ sub }), d).then(parse);
const ids = (b: { rows: { member: { userId: string } }[]; notStarted: { userId: string }[] }) => [...b.rows.map((r) => r.member.userId), ...b.notStarted.map((m) => m.userId)];
const bench = (d: D, sub: string, date: string, weightKg: number, reps: number) => gymPut(d, date, "gx-bench-press", { sets: sets(3, weightKg, reps, true) }, sub);
const share = (d: D, sub: string, level: string) =>
  squadPut(makeEvent({ sub, body: { weeklyTarget: 3, leaderboardVisible: true, shareBodyWeight: false, nutritionSharing: level } }), d);

describe("access and privacy", () => {
  it("asks callers without a profile to finish setup", async () => {
    const { deps } = makeDeps();
    expect((await boards(deps as D, "nobody")).status).toBe(409);
    expect((await fameGet(makeEvent({ sub: "nobody" }), deps).then(parse)).status).toBe(409);
  });

  it("drops a hidden member for others; they still see their own points, unranked", async () => {
    const { deps } = await setup();
    await bench(deps, "user-1", "2026-11-11", 60, 8);
    await bench(deps, "user-2", "2026-11-11", 60, 8);
    await squadPut(makeEvent({ sub: "user-2", body: { weeklyTarget: 3, leaderboardVisible: false, shareBodyWeight: false } }), deps);

    const forA = (await boards(deps, "user-1")).body;
    expect(forA.week).toMatchObject({ start: "2026-11-09", end: "2026-11-15" });
    expect(ids(forA)).toEqual(["user-1"]);
    expect(forA.rows[0]).toMatchObject({ rank: 1, points: 10, breakdown: [{ type: "workout_day", count: 1, points: 10 }] });

    const forB = (await boards(deps, "user-2")).body;
    expect(forB.viewer.hidden).toBe(true);
    expect(ids(forB)).toEqual(["user-1"]);
    expect(forB.you).toMatchObject({ rank: null, points: 10 });
  });

  it("never serialises body weight, timezone, username, calories or targets", async () => {
    const { deps, profiles } = await setup();
    await profiles.upsert("user-1", "alice", { ...validProfile, bodyWeightKg: 80, dailyProteinTarget: 150 }, "2026-01-01T00:00:00.000Z");
    await bench(deps, "user-1", "2026-11-10", 60, 8);
    await bench(deps, "user-1", "2026-11-11", 65, 5);
    const text = JSON.stringify([(await boards(deps, "user-2")).body, (await feedGet(makeEvent({ sub: "user-2" }), deps).then(parse)).body, (await fameGet(makeEvent({ sub: "user-2" }), deps).then(parse)).body]);
    for (const leak of ["bodyWeight", "timezone", "username", "Calorie", "Asia/Kolkata", "alice", "2200", "150"]) expect(text, leak).not.toContain(leak);
  });
});

describe("scoring", () => {
  it("counts a PR only after 3 earlier sessions, and unticked sets earn nothing", async () => {
    const ctx = await setup();
    for (const [day, kg] of [["05", 60], ["06", 60], ["07", 62.5]] as const) {
      ctx.setNow(`2026-11-${day}T10:00:00.000Z`);
      await bench(ctx.deps, "user-1", `2026-11-${day}`, kg, 8); // 7 Nov is a PR on the 3rd session: baseline, no points
    }
    ctx.setNow("2026-11-09T10:00:00.000Z");
    await bench(ctx.deps, "user-1", "2026-11-09", 65, 8);
    await gymPut(ctx.deps, "2026-11-09", "gx-barbell-squat", { sets: sets(3, 100, 5, false) }, "user-1");
    const me = (await boards(ctx.deps, "user-1")).body.you;
    expect(me).toMatchObject({ rank: 1, points: 25 });
    expect(me.breakdown).toEqual([{ type: "workout_day", count: 1, points: 10 }, { type: "pr", count: 1, points: 15 }]);
  });
});

describe("session feed order", () => {
  it("lists newest day first, even when an earlier day is logged later", async () => {
    const { deps } = await setup();
    await bench(deps, "user-1", "2026-11-11", 60, 8);
    await bench(deps, "user-1", "2026-11-09", 60, 8); // backfilled after today's session
    await bench(deps, "user-1", "2026-11-10", 60, 8);
    const items = (await feedGet(makeEvent({ sub: "user-2" }), deps).then(parse)).body.items;
    expect(items.filter((i: { kind: string }) => i.kind === "workout_day").map((i: { date: string }) => i.date)).toEqual(["2026-11-11", "2026-11-10", "2026-11-09"]);
  });
});

describe("targets prompt", () => {
  it("lets a member dismiss the prompt without confirming", async () => {
    const { deps, profiles } = await setup();
    const { targetsConfirmedAt: _c, ...alice } = profiles.items.get("user-1")!;
    profiles.items.set("user-1", alice);
    const res = parse(await targetsPut(makeEvent({ sub: "user-1", body: { dismiss: true } }), deps));
    expect(res.body.profile).toMatchObject({ targetsConfirmed: false, targetsPromptDismissed: true });
    expect((await boards(deps, "user-1")).body.viewer.targetsPrompt).toBe(false);
    expect(parse(await targetsPut(makeEvent({ sub: "user-1", body: { dailyCalorieTarget: 100 } }), deps)).status).toBe(400);
  });
});
