import { describe, expect, it } from "vitest";
import { handle as getWrapped } from "../src/handlers/squad-wrapped-get";
import { handle as squadPut } from "../src/handlers/me-squad-put";
import type { LineLogger } from "../src/lib/lab-reports";
import { makeDeps, makeEvent, parse, seedProfile, validProfile } from "./fakes";
import { gymPut, sets } from "./gym-helpers";

type D = Parameters<typeof getWrapped>[1];

class RecordingLogger implements LineLogger {
  readonly lines: string[] = [];
  info(line: string) {
    this.lines.push(line);
  }
  error(line: string) {
    this.lines.push(line);
  }
}

const wrapped = (deps: D, opts: Parameters<typeof makeEvent>[0] = {}, log: LineLogger = new RecordingLogger()) =>
  getWrapped(makeEvent({ sub: "user-1", ...opts }), deps, log).then(parse);
const asAdmin = { groups: "[admin]", queryStringParameters: { preview: "1" } };

/** The last minute of 29 Dec and the first of 30 Dec, squad time (Asia/Kolkata). */
const CLOSED = "2026-12-29T18:29:00.000Z";
const OPEN = "2026-12-29T18:30:00.000Z";

async function squad(now = CLOSED) {
  const ctx = makeDeps(now);
  await seedProfile(ctx.profiles, "user-1", "Asia/Kolkata", "alice");
  return ctx;
}

type Ctx = Awaited<ReturnType<typeof squad>>;

const join = (ctx: Ctx, sub: string, displayName: string) =>
  ctx.profiles.upsert(sub, `name-${sub}`, { ...validProfile, displayName }, "2026-01-01T00:00:00.000Z");

const hide = (ctx: Ctx, sub: string) =>
  squadPut(makeEvent({ sub, body: { weeklyTarget: 3, leaderboardVisible: false, shareBodyWeight: false } }), ctx.deps);

/** A ticked set on each date (oldest first), saved with the clock on that day so it is inside the edit window. */
async function lift(ctx: Ctx, sub: string, exerciseId: string, dates: readonly string[]) {
  for (const date of dates) {
    ctx.setNow(`${date}T04:00:00.000Z`);
    const r = await gymPut(ctx.deps, date, exerciseId, { sets: sets(1, 60, 10, true) }, sub);
    expect(r.status).toBe(200);
  }
}
const train = (ctx: Ctx, sub: string, ...dates: string[]) => lift(ctx, sub, "gx-bench-press", dates);

describe("GET /squad/wrapped (feature 038): the open window", () => {
  it("is closed to members before 30 Dec; only an admin may preview", async () => {
    const { deps } = await squad();
    expect(await wrapped(deps)).toMatchObject({ status: 404, body: { error: { code: "NOT_OPEN" } } });
    expect(await wrapped(deps, { queryStringParameters: { preview: "1" } })).toMatchObject({
      status: 404,
      body: { error: { code: "NOT_OPEN" } },
    });
    expect(await wrapped(deps, asAdmin)).toMatchObject({ status: 200, body: { preview: true } });
  });

  it("opens to members at 00:00 on 30 Dec", async () => {
    const { deps } = await squad(OPEN);
    expect(await wrapped(deps)).toMatchObject({ status: 200, body: { year: 2026, preview: false } });
  });

  it("opens early with the dev-only override, without calling it a preview", async () => {
    const { deps } = await squad("2026-12-18T04:00:00.000Z");
    deps.wrappedOpensOn = "2026-12-18";
    expect(await wrapped(deps)).toMatchObject({ status: 200, body: { preview: false } });
  });

  it("needs a profile", async () => {
    const { deps } = makeDeps(OPEN);
    expect(await wrapped(deps)).toMatchObject({ status: 409, body: { error: { code: "PROFILE_REQUIRED" } } });
  });
});

describe("GET /squad/wrapped: who is in the race", () => {
  it("keeps a hidden caller out of their own race, but still counts their days", async () => {
    const ctx = await squad();
    await join(ctx, "user-2", "Swathi");
    await join(ctx, "user-3", "Amit");
    await train(ctx, "user-1", "2026-12-07", "2026-12-08");
    await train(ctx, "user-2", "2026-12-07", "2026-12-14");
    await train(ctx, "user-3", "2026-12-15");
    await hide(ctx, "user-1");
    ctx.setNow(OPEN);

    const r = await wrapped(ctx.deps);
    expect(r.body.you).toEqual({ inRace: false, hidden: true, total: 2, place: null });
    expect(r.body.race.runners.map((x: { userId: string; isYou: boolean }) => [x.userId, x.isYou])).toEqual([
      ["user-2", false],
      ["user-3", false],
    ]);
  });

  it("leaves a hidden member out, and their earlier first workout doesn't move week 1", async () => {
    const ctx = await squad();
    await join(ctx, "user-2", "Swathi");
    await join(ctx, "user-4", "Hana");
    await train(ctx, "user-4", "2026-11-10");
    await train(ctx, "user-1", "2026-12-07");
    await train(ctx, "user-2", "2026-12-08", "2026-12-15");
    await hide(ctx, "user-4");
    ctx.setNow(OPEN);

    const r = await wrapped(ctx.deps);
    expect(r.body.period.start).toBe("2026-12-07");
    expect(r.body.period.weeks).toHaveLength(3);
    expect(r.body.race.runners.map((x: { userId: string }) => x.userId)).toEqual(["user-2", "user-1"]);
    expect(r.body.you).toEqual({ inRace: true, hidden: false, total: 1, place: 2 });
    // Only what may be shown about another member (FR-051).
    expect(Object.keys(r.body.race.runners[0]).sort()).toEqual(["avatarUrl", "displayName", "isYou", "place", "total", "userId", "weekly"]);
    // Feature 046: only the caller's own chapter may carry kg; the squad cards name runners only, never the hidden member.
    const { chapter, ...shared } = r.body;
    expect(JSON.stringify(shared)).not.toMatch(/Asia\/Kolkata|name-user|weightKg|calories|user-4/);
    expect(r.body.roles.map((x: { userId: string }) => x.userId)).toEqual(["user-2", "user-1"]);
    expect(chapter.biggestLift).toMatchObject({ name: "Bench Press" });
  });

  it("has no race with a single runner", async () => {
    const ctx = await squad();
    await join(ctx, "user-2", "Swathi");
    await train(ctx, "user-1", "2026-12-07");
    ctx.setNow(OPEN);

    const r = await wrapped(ctx.deps);
    expect(r.body.race).toBeNull();
    expect(r.body.you).toEqual({ inRace: true, hidden: false, total: 1, place: 1 });
  });
});

describe("GET /squad/wrapped: roasts", () => {
  it("roasts the caller from their own logs only", async () => {
    const ctx = await squad();
    await join(ctx, "user-2", "Bob");
    const december = (n: number) => Array.from({ length: n }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
    await train(ctx, "user-2", ...december(19)); // chest days and no leg days
    await lift(ctx, "user-1", "gx-bicep-curl", december(8));
    ctx.setNow(OPEN);

    const mine = (await wrapped(ctx.deps)).body.roasts;
    expect(mine).toEqual([expect.objectContaining({ id: "one-love", days: 8, gymDays: 8, next: null })]);
    const theirs = (await wrapped(ctx.deps, { sub: "user-2" })).body.roasts;
    expect(theirs.map((r: { id: string }) => r.id)).toContain("leg-day");
  });
});

describe("GET /squad/wrapped: log lines", () => {
  it("logs the outcome with counts and timings in [ ], never names or days", async () => {
    const ctx = await squad();
    await join(ctx, "user-2", "Swathi");
    await train(ctx, "user-1", "2026-12-07", "2026-12-08");
    await train(ctx, "user-2", "2026-12-07");
    const log = new RecordingLogger();

    await wrapped(ctx.deps, {}, log);
    ctx.setNow(OPEN);
    await wrapped(ctx.deps, {}, log);

    expect(log.lines).toHaveLength(2);
    expect(log.lines[0]).toMatch(/^\[squad-wrapped\] refused \[not-open\] in \[\d+\]ms$/);
    expect(log.lines[1]).toMatch(
      /^\[squad-wrapped\] served \[open\] with \[2\] runners, \[\d+\] weeks, \[\d+\] roasts, \[\d+\] roles, in race \[true\] in \[\d+\]ms$/,
    );
    for (const line of log.lines) expect(line).not.toMatch(/Swathi|alice|user-/);
  });

  it("logs the error name and rethrows when a read fails", async () => {
    const { deps } = await squad(OPEN);
    deps.squad.getSquadSettings = () => Promise.reject(new TypeError("boom"));
    const log = new RecordingLogger();

    await expect(getWrapped(makeEvent({ sub: "user-1" }), deps, log)).rejects.toThrow("boom");
    expect(log.lines).toEqual([expect.stringMatching(/^\[squad-wrapped\] failed with \[TypeError\] in \[\d+\]ms$/)]);
  });
});
