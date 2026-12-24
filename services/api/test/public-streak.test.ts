import { describe, expect, it } from "vitest";
import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { PublicStreakSchema } from "@calci/shared";
import { generateStreakShareId, generateToken, hashToken } from "@calci/shared/ai-credential";
import { handle } from "../src/handlers/public-streak-get";
import { PublicStreakService, StreakShareService } from "../src/lib/streak-share";
import type { LineLogger } from "../src/lib/lab-reports";
import { makeDeps, seedProfile } from "./fakes";
import { stats, streakEvent } from "./streak-share-helpers";

const NOW = "2026-12-24T03:00:00.000Z"; // Thursday 24 Dec, 08:30 in Kolkata

class RecordingLogger implements LineLogger {
  readonly lines: string[] = [];
  info(line: string) {
    this.lines.push(line);
  }
  error(line: string) {
    this.lines.push(line);
  }
}

async function setup() {
  const made = makeDeps(NOW);
  await seedProfile(made.profiles);
  made.squad.stats.set("user-1", stats());
  const log = new RecordingLogger();
  const owner = new StreakShareService(made.streakShares, made.deps.now, log);
  const service = new PublicStreakService(made.streakShares, made.profiles, made.squad, made.deps.now, log);
  return { ...made, log, owner, service };
}

async function get(made: Awaited<ReturnType<typeof setup>>, shareId: string | undefined) {
  const res = (await handle(streakEvent(shareId), made.deps, made.service)) as APIGatewayProxyStructuredResultV2;
  return { status: res.statusCode, headers: res.headers ?? {}, raw: res.body ?? "", body: res.body ? JSON.parse(res.body) : undefined };
}

describe("GET /public/streak/{shareId} (feature 042)", () => {
  it("returns exactly the owner's streak in workout days and latest workout date, cacheable and open to any origin", async () => {
    const made = await setup();
    const { shareId } = await made.owner.turnOn("user-1");

    const r = await get(made, shareId);
    expect(r.status).toBe(200);
    expect(PublicStreakSchema.parse(r.body)).toEqual({ streak: 9, lastWorkoutDate: "2026-12-23" });
    expect(Object.keys(r.body).sort()).toEqual(["lastWorkoutDate", "streak"]);
    expect(r.headers["cache-control"]).toBe("public, max-age=300");
    expect(r.headers["access-control-allow-origin"]).toBe("*");
    for (const secret of ["user-1", "Alice", "alice", "Kolkata", "2200"]) expect(r.raw).not.toContain(secret);
    expect((await made.streakShares.get("user-1"))?.lastUsedAt).toBe(NOW);
  });

  it("gives 0 and no date to a member with no workouts yet", async () => {
    const made = await setup();
    made.squad.stats.delete("user-1");
    const { shareId } = await made.owner.turnOn("user-1");
    expect((await get(made, shareId)).body).toEqual({ streak: 0, lastWorkoutDate: null });
  });

  it("answers the same 404 for unknown, malformed, missing and AI-key ids", async () => {
    const made = await setup();
    await made.owner.turnOn("user-1");
    for (const id of [generateStreakShareId(), "user-1", generateToken(), undefined]) {
      const r = await get(made, id);
      expect(r.status).toBe(404);
      expect(r.body.error.code).toBe("NOT_FOUND");
      expect(r.headers["access-control-allow-origin"]).toBe("*");
    }
  });

  it("stops answering a replaced or turned-off link (new service, so no cache)", async () => {
    const made = await setup();
    const first = await made.owner.turnOn("user-1");
    const second = await made.owner.turnOn("user-1");
    expect(second.replaced).toBe(true);
    expect((await get(made, first.shareId)).status).toBe(404);
    expect((await get({ ...made, service: new PublicStreakService(made.streakShares, made.profiles, made.squad, made.deps.now) }, second.shareId)).status).toBe(200);

    expect(await made.owner.turnOff("user-1")).toBe(true);
    const fresh = { ...made, service: new PublicStreakService(made.streakShares, made.profiles, made.squad, made.deps.now) };
    expect((await get(fresh, second.shareId)).status).toBe(404);
    expect(await made.owner.turnOff("user-1")).toBe(false);
  });

  it("serves from its cache for 5 minutes, then reads the table again", async () => {
    const made = await setup();
    const { shareId } = await made.owner.turnOn("user-1");
    expect((await get(made, shareId)).body.streak).toBe(9);

    made.squad.stats.set("user-1", { ...stats(), weeks: { ...stats().weeks, "2026-12-21": { days: 3, target: 3 } } });
    made.setNow("2026-12-24T03:04:59.000Z");
    expect((await get(made, shareId)).body.streak).toBe(9);

    made.setNow("2026-12-24T03:05:01.000Z");
    expect((await get(made, shareId)).body.streak).toBe(10);
    expect(made.log.lines.filter((l) => l.includes("from [cache]"))).toHaveLength(1);
  });

  it("still serves the streak when recording 'last used' fails", async () => {
    const made = await setup();
    const { shareId } = await made.owner.turnOn("user-1");
    made.streakShares.failNextTouch = true;
    expect((await get(made, shareId)).status).toBe(200);
    expect(made.log.lines.some((l) => l.includes("touch failed") && l.includes("[ProvisionedThroughputExceededException]"))).toBe(true);
  });

  it("never logs the share id, its full hash, the user id or the streak", async () => {
    const made = await setup();
    const { shareId } = await made.owner.turnOn("user-1");
    await get(made, shareId);
    await get(made, shareId);
    await made.owner.turnOff("user-1");
    const all = made.log.lines.join("\n");
    expect(all).not.toContain(shareId);
    expect(all).not.toContain(hashToken(shareId));
    expect(all).not.toContain("user-1");
    expect(all).toContain(`[${hashToken(shareId).slice(0, 8)}]`);
    for (const line of made.log.lines) expect(line).toMatch(/^\[(public-streak|streak-share)\] /);
  });
});
