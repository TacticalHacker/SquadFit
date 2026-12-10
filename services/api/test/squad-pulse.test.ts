import { describe, expect, it } from "vitest";
import { handle as createRaid } from "../src/handlers/admin-raid-post";
import { handle as getPulse } from "../src/handlers/squad-pulse-get";
import { handle as squadPut } from "../src/handlers/me-squad-put";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";
import { gymPut, sets } from "./gym-helpers";

type D = Parameters<typeof getPulse>[1];
const pulse = (deps: D, sub = "user-1") => getPulse(makeEvent({ sub }), deps).then(parse);
const optIn = (deps: D, sub: string, body: Record<string, unknown>) =>
  squadPut(makeEvent({ sub, body: { weeklyTarget: 3, leaderboardVisible: true, shareBodyWeight: false, ...body } }), deps).then(parse);

async function squad() {
  const ctx = makeDeps("2026-12-01T04:00:00.000Z"); // 09:30 IST
  await seedProfile(ctx.profiles, "user-1", "Asia/Kolkata", "alice");
  await seedProfile(ctx.profiles, "user-2", "Asia/Kolkata", "bob");
  await seedProfile(ctx.profiles, "user-3", "Asia/Kolkata", "cara");
  return ctx;
}

describe("GET /squad/pulse (feature 023)", () => {
  it("orders the strip and never sends save times, timezones or usernames", async () => {
    const { deps, setNow } = await squad();
    await gymPut(deps, "2026-12-01", "gx-bench-press", { sets: sets(1, 60, 10, true) }, "user-3");
    setNow("2026-12-01T05:00:00.000Z");
    await gymPut(deps, "2026-12-01", "gx-bench-press", { sets: sets(1, 60, 10, true) }, "user-2");
    const r = await pulse(deps);
    expect(r.status).toBe(200);
    expect(r.body.members.map((m: { userId: string; trainedToday: boolean }) => [m.userId, m.trainedToday])).toEqual([
      ["user-1", false],
      ["user-2", true],
      ["user-3", true],
    ]);
    expect(r.body.raid).toBeNull();
    expect(r.body.members.map((m: { streakDays: number }) => m.streakDays)).toEqual([0, 1, 1]);
    expect(JSON.stringify(r.body)).not.toMatch(/2026-12-01T|Asia\/Kolkata|alice|bob/);
  });

  it("training now is opt-in, lasts 45 minutes and ignores backfills and edits; hidden members are absent", async () => {
    const { deps, setNow, profiles } = await squad();
    const now = (sub: string) => pulse(deps).then((r) => r.body.members.find((m: { userId: string }) => m.userId === sub).trainingNow);

    await gymPut(deps, "2026-12-01", "gx-bench-press", { sets: sets(2, 60, 10, true) }, "user-2");
    expect(await now("user-2")).toBe(false); // off by default
    expect((await pulse(deps, "user-2")).body.you.askTrainingNow).toBe(true);
    await optIn(deps, "user-2", { showTrainingNow: true, trainingPromptAnswered: true });
    expect(await now("user-2")).toBe(true);
    expect((await pulse(deps, "user-2")).body.you).toMatchObject({ askTrainingNow: false, showTrainingNow: true, streak: { atRisk: false } });

    setNow("2026-12-01T04:40:00.000Z");
    await gymPut(deps, "2026-12-01", "gx-bench-press", { sets: [...sets(1, 65, 10, true), ...sets(1, 60, 10, true)] }, "user-2"); // edit only
    await gymPut(deps, "2026-11-30", "gx-barbell-row", { sets: sets(1, 50, 10, true) }, "user-2"); // backfill
    setNow("2026-12-01T04:45:00.000Z");
    expect(await now("user-2")).toBe(false);

    profiles.items.set("user-2", { ...profiles.items.get("user-2")!, leaderboardVisible: false });
    expect((await pulse(deps)).body.members.some((m: { userId: string }) => m.userId === "user-2")).toBe(false);
  });

  it("carries the live raid's pace", async () => {
    const { deps, setNow } = await squad();
    setNow("2026-11-27T06:00:00.000Z");
    const created = await createRaid(
      makeEvent({ sub: "user-1", groups: "[admin]", username: "alice", body: { name: "Siege", startsAt: "2026-11-30T18:30:00.000Z", endsAt: "2026-12-07T18:30:00.000Z", targetKg: 40_000 } }),
      deps,
    ).then(parse);
    expect(created.status).toBe(201);
    setNow("2026-12-03T06:00:00.000Z");
    await gymPut(deps, "2026-12-03", "gx-bench-press", { sets: sets(2, 100, 10, true) }, "user-2");
    expect((await pulse(deps)).body.raid).toMatchObject({ name: "Siege", totalKg: 2000, todayKg: 2000, targetTodayKg: 8000, todayDone: false, daysLeft: 5 });
  });
});
