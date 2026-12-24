import { describe, expect, it } from "vitest";
import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { handle } from "../src/handlers/public-streak-get";
import { PublicStreakService } from "../src/lib/streak-share";
import { makeDeps, seedProfile } from "./fakes";
import { callTool, seedKey, toolText } from "./mcp-helpers";
import { stats, streakEvent } from "./streak-share-helpers";

describe("MCP streak share tools (feature 042)", () => {
  it("turns the link on for the key's member, shows it once, reports status and turns it off", async () => {
    const { deps, profiles, squad, streakShares } = makeDeps("2026-12-24T03:00:00.000Z");
    await seedProfile(profiles);
    squad.stats.set("user-1", stats());
    const token = await seedKey(deps);

    const off = JSON.parse(toolText(await callTool(deps, token, "get_streak_share", {})).text);
    expect(off).toEqual({ on: false, createdAt: null, lastUsedAt: null });

    const made = toolText(await callTool(deps, token, "share_streak", { userId: "someone-else" }));
    expect(made.isError).toBe(false);
    const out = JSON.parse(made.text);
    expect(out.url).toMatch(/^https:\/\/api\.example\.com\/public\/streak\/sfs_[A-Za-z0-9_-]{43}$/);
    expect(await streakShares.get("someone-else")).toBeNull();

    // The link works, read anonymously.
    const shareId = out.url.split("/").at(-1);
    const service = new PublicStreakService(streakShares, profiles, squad, deps.now);
    const res = (await handle(streakEvent(shareId), deps, service)) as APIGatewayProxyStructuredResultV2;
    expect(JSON.parse(res.body!)).toEqual({ streak: 9, lastWorkoutDate: "2026-12-23" });

    // Status never shows the link again.
    const status = toolText(await callTool(deps, token, "get_streak_share", {})).text;
    expect(JSON.parse(status)).toEqual({ on: true, createdAt: "2026-12-24T03:00:00.000Z", lastUsedAt: "2026-12-24T03:00:00.000Z" });
    expect(status).not.toContain(shareId);

    // A second call replaces the link.
    const again = JSON.parse(toolText(await callTool(deps, token, "share_streak", {})).text);
    expect(again.url).not.toBe(out.url);
    expect(again.done).toContain("old link no longer works");

    const stopped = JSON.parse(toolText(await callTool(deps, token, "stop_streak_share", {})).text);
    expect(stopped.done).toContain("turned off");
    expect(await streakShares.get("user-1")).toBeNull();
    const fresh = new PublicStreakService(streakShares, profiles, squad, deps.now);
    expect(((await handle(streakEvent(again.url.split("/").at(-1)), deps, fresh)) as APIGatewayProxyStructuredResultV2).statusCode).toBe(404);
  });
});
