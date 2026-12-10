import { describe, expect, it } from "vitest";
import { handle as adminGet } from "../src/handlers/admin-programs-get";
import { handle as adminPost } from "../src/handlers/admin-programs-post";
import { handle as adminPut } from "../src/handlers/admin-program-put";
import { handle as foodPost } from "../src/handlers/food-entry-post";
import { handle as meProgram } from "../src/handlers/me-program-put";
import { handle as getProgram } from "../src/handlers/squad-program-get";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";
import { gymPut, sets } from "./gym-helpers";

type D = Parameters<typeof adminPost>[1];
const admin = { sub: "user-1", groups: "[admin]", username: "alice" };
const input = (over: Record<string, unknown> = {}) => ({
  name: "30-Day Lean Cut",
  pitch: "Two meals, move daily.",
  startDate: "2026-12-14",
  lengthDays: 30,
  checks: { meals: { min: 2 }, moved: true },
  clearDays: 20,
  sections: [{ title: "Meals", body: "1 carb + 1 protein + veg" }],
  weekFocus: ["Set the routine"],
  suggestedTargets: { dailyCalorieTarget: 2050, dailyProteinTarget: 150 },
  ...over,
});

const create = (deps: D, body: unknown, as: Record<string, string> = admin) => adminPost(makeEvent({ ...as, body }), deps).then(parse);
const act = (deps: D, programId: string, body: unknown) => adminPut(makeEvent({ ...admin, body, pathParameters: { programId } }), deps).then(parse);
const me = (deps: D, body: unknown, sub = "user-2") => meProgram(makeEvent({ sub, body }), deps).then(parse);
const card = (deps: D, sub = "user-2", id?: string) => getProgram(makeEvent({ sub, ...(id ? { queryStringParameters: { id } } : {}) }), deps).then(parse);
const meal = (deps: D, date: string, m: string, sub = "user-2") =>
  foodPost(makeEvent({ sub, body: { kind: "typed", meal: m, name: "Rice", calories: 300 }, pathParameters: { date } }), deps).then(parse);

/** Admin + three members; the Lean Cut published on Thu 10 Dec for Mon 14 Dec (IST). */
async function setup() {
  const ctx = makeDeps("2026-12-10T06:00:00.000Z");
  await seedProfile(ctx.profiles, "user-1", "Asia/Kolkata", "alice");
  await seedProfile(ctx.profiles, "user-2", "Asia/Kolkata", "nikhil");
  await seedProfile(ctx.profiles, "user-3", "Asia/Kolkata", "roshan");
  await seedProfile(ctx.profiles, "user-4", "Asia/Kolkata", "hidden");
  const created = await create(ctx.deps, input());
  expect(created.status).toBe(201);
  const { programId, updatedAt } = created.body.program as { programId: string; updatedAt: string };
  expect((await act(ctx.deps, programId, { action: "publish", expectedUpdatedAt: updatedAt })).status).toBe(200);
  return { ...ctx, programId };
}

describe("programs: admin and joining (feature 027)", () => {
  it("drafts are admin-only; members see the published program upcoming", async () => {
    const ctx = makeDeps("2026-12-10T06:00:00.000Z");
    await seedProfile(ctx.profiles, "user-2", "Asia/Kolkata", "nikhil");
    expect((await create(ctx.deps, input(), { sub: "user-2" })).status).toBe(403);
    expect((await adminGet(makeEvent({ sub: "user-2" }), ctx.deps).then(parse)).status).toBe(403);
    const draft = await create(ctx.deps, input());
    expect((await card(ctx.deps)).body.program).toBeNull();
    expect((await card(ctx.deps, "user-2", draft.body.program.programId)).status).toBe(404);

    const { deps, programId } = await setup();
    const c = await card(deps);
    expect(c.body.program).toMatchObject({ programId, status: "upcoming", joinUntil: "2026-12-20" });
    expect(c.body.you).toMatchObject({ joined: false, canJoin: true, target: 20 });
  });

  it("dates the joined moment on the day they joined, not the program start, and repairs old ones", async () => {
    const { deps, programId, squad } = await setup();
    await me(deps, { action: "join", programId, goal: { type: "habit" } }); // Thu 10 Dec, program starts Mon 14 Dec
    const joinedMoment = async () => (await squad.listMemberFeed("user-2")).find((f) => f.eventId === `prog#${programId}#joined`)!;
    expect((await joinedMoment()).eventDate).toBe("2026-12-10");

    // An item stored by the old code with the start date is corrected on the next refresh, reactions kept.
    const stored = await joinedMoment();
    await squad.putFeed({ ...stored, eventDate: "2026-12-14", reactions: { ...stored.reactions, muscle: 1 } });
    await meal(deps, "2026-12-10", "lunch");
    expect(await joinedMoment()).toMatchObject({ eventDate: "2026-12-10", createdAt: stored.createdAt, reactions: { muscle: 1 } });
  });

  it("join window, one program at a time, idempotent join and leave", async () => {
    const { deps, programId, setNow, squad } = await setup();
    const later = await create(deps, input({ startDate: "2027-02-01", lengthDays: 7, clearDays: 5, weekFocus: [] }));
    await act(deps, later.body.program.programId, { action: "publish", expectedUpdatedAt: later.body.program.updatedAt });

    const joined = await me(deps, { action: "join", programId, goal: { type: "lose", kg: 3 } });
    expect(joined.body.you).toMatchObject({ joined: true, goal: { type: "lose", kg: 3 }, joinDate: "2026-12-14" });
    expect((await me(deps, { action: "join", programId, goal: { type: "habit" } })).status).toBe(200);
    expect((await me(deps, { action: "join", programId: later.body.program.programId, goal: { type: "habit" } })).status).toBe(409);
    expect((await squad.listMemberFeed("user-2")).map((f) => f.eventId)).toContain(`prog#${programId}#joined`);

    // Day 7 (Sun 20 Dec) is the last join day: target scales to the 24 days left.
    setNow("2026-12-20T06:00:00.000Z");
    const late = await me(deps, { action: "join", programId, goal: { type: "habit" } }, "user-3");
    expect(late.body.you).toMatchObject({ joinDate: "2026-12-20", windowDays: 24, target: 16 });
    setNow("2026-12-21T06:00:00.000Z");
    const closed = await me(deps, { action: "join", programId, goal: { type: "habit" } }, "user-4");
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe("JOIN_CLOSED");

    const left = await me(deps, { action: "leave", programId });
    expect(left.body.you.joined).toBe(false);
    expect(left.body.squad.members.map((r: { member: { userId: string } }) => r.member.userId)).toEqual(["user-3"]);
    expect((await squad.listMemberFeed("user-2")).filter((f) => f.eventId.startsWith("prog#"))).toEqual([]);
  });

  it("a protein goal needs a confirmed target, or confirms the program's suggestion", async () => {
    const { deps, programId, profiles } = await setup();
    const refused = await me(deps, { action: "join", programId, goal: { type: "protein" } });
    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe("PROTEIN_TARGET_REQUIRED");
    const ok = await me(deps, { action: "join", programId, goal: { type: "protein" }, useSuggestedTargets: true });
    expect(ok.status).toBe(200);
    expect(ok.body.you.proteinTargetConfirmed).toBe(true);
    const p = await profiles.get("user-2");
    expect(p).toMatchObject({ dailyCalorieTarget: 2050, dailyProteinTarget: 150 });
    expect(p?.targetsConfirmedAt).toBeDefined();
  });

  it("moving the start earlier after members joined moves their join date with it", async () => {
    const { deps, programId, programs, setNow } = await setup(); // starts Mon 14 Dec; today Thu 10 Dec
    await me(deps, { action: "join", programId, goal: { type: "lose", kg: 4 } });
    const prev = (await programs.getProgram(programId))!;
    const edited = await act(deps, programId, { action: "edit", expectedUpdatedAt: prev.updatedAt, input: input({ startDate: "2026-12-11" }) });
    expect(edited.status).toBe(200);
    expect((await programs.getMembership("user-2", programId))?.joinDate).toBe("2026-12-11");

    setNow("2026-12-11T06:00:00.000Z"); // day 1
    const c = await card(deps);
    expect(c.status).toBe(200);
    expect(c.body.program).toMatchObject({ status: "live", day: 1 });
    expect(c.body.you).toMatchObject({ joined: true, joinDate: "2026-12-11", windowDays: 30, target: 20 });
    expect(c.body.you.today).not.toBeNull();
  });

  it("a join date stranded after today (data from before the fix) still serves the card and repairs on rejoin", async () => {
    const { deps, programId, programs, setNow } = await setup();
    await me(deps, { action: "join", programId, goal: { type: "habit" } });
    setNow("2026-12-14T06:00:00.000Z");
    const m = (await programs.getMembership("user-2", programId))!;
    expect((await programs.putMembership({ ...m, joinDate: "2026-12-21", version: m.version + 1 }, m.version))).toBe("ok");

    const c = await card(deps);
    expect(c.status).toBe(200);
    expect(c.body.you.today).toBeNull();

    // Joining again (e.g. changing nothing) puts the window back on the start.
    expect((await me(deps, { action: "join", programId, goal: { type: "habit" } })).body.you.joinDate).toBe("2026-12-14");
  });
});

describe("programs: counting from existing logs", () => {
  it("lunch + dinner + a ticked set make today count, with nothing program-specific", async () => {
    const { deps, programId, setNow } = await setup();
    await me(deps, { action: "join", programId, goal: { type: "lose", kg: 3 } });
    setNow("2026-12-15T06:00:00.000Z"); // day 2

    await meal(deps, "2026-12-15", "lunch");
    let c = await card(deps);
    expect(c.body.you.today).toMatchObject({ day: 2, counts: false, open: ["meals", "moved"], mealsNeeded: 1 });
    await meal(deps, "2026-12-15", "dinner");
    const saved = await gymPut(deps, "2026-12-15", "gx-bench-press", { sets: sets(3, 60, 8, true) }, "user-2");
    expect(saved.body.program).toEqual({ day: 2, countsNow: true, newlyCounted: true });

    c = await card(deps);
    expect(c.body.you).toMatchObject({ countedDays: 1, counted: ["2026-12-15"], today: { counts: true, open: [] } });
    expect(c.body.squad).toMatchObject({ joined: 1, showedUpToday: 1 });
  });

  it("never names a hidden member and never shows another member's goal", async () => {
    const { deps, programId, setNow, profiles, squad } = await setup();
    await profiles.setSquadSettings("user-4", { weeklyTarget: 3, leaderboardVisible: false, shareBodyWeight: false }, "2026-12-10T06:00:00.000Z");
    await me(deps, { action: "join", programId, goal: { type: "lose", kg: 4 } }, "user-4");
    await me(deps, { action: "join", programId, goal: { type: "habit" } }, "user-2");
    setNow("2026-12-15T06:00:00.000Z");
    await meal(deps, "2026-12-15", "lunch", "user-4");
    await meal(deps, "2026-12-15", "dinner", "user-4");
    await gymPut(deps, "2026-12-15", "gx-bench-press", { sets: sets(3, 60, 8, true) }, "user-4");

    const seen = await card(deps, "user-3");
    expect(seen.body.squad).toMatchObject({ joined: 2, showedUpToday: 1 });
    expect(seen.body.squad.members.map((r: { member: { userId: string } }) => r.member.userId)).toEqual(["user-2"]);
    const text = JSON.stringify(seen.body);
    expect(text).not.toContain("user-4");
    expect(seen.body.squad.members[0]).not.toHaveProperty("goal");
    expect(seen.body.you.goal).toBeNull();
    expect((await squad.listMemberFeed("user-4")).filter((f) => f.eventId.startsWith("prog#"))).toEqual([]);
  });
});
