import { describe, expect, it } from "vitest";
import { hashToken } from "@calci/shared/ai-credential";
import { route } from "../src/handlers/me-get";
import type { Deps } from "../src/lib/deps";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";
import { call, mcpEvent, seedKey } from "./mcp-helpers";

const me = async (deps: Deps, method: "GET" | "POST" | "DELETE", sub = "user-1") =>
  parse(await route({ ...makeEvent({ sub }), routeKey: `${method} /me/ai-key` }, deps));
const mcpStatus = async (deps: Deps, token: string) => (await call(deps, mcpEvent({ token, body: { jsonrpc: "2.0", id: 1, method: "tools/list" } }))).status;

describe("/me/ai-key (feature 043)", () => {
  it("creates a working key, replaces it and revokes it", async () => {
    const { deps, profiles } = makeDeps();
    await seedProfile(profiles);
    expect((await me(deps, "GET")).body).toEqual({ key: null });

    const first = await me(deps, "POST");
    expect(first.status).toBe(201);
    expect(await mcpStatus(deps, first.body.key)).toBe(200);

    const second = await me(deps, "POST");
    expect(await mcpStatus(deps, first.body.key)).toBe(401);
    expect(await mcpStatus(deps, second.body.key)).toBe(200);

    expect((await me(deps, "DELETE")).status).toBe(204);
    expect((await me(deps, "DELETE")).status).toBe(204);
    expect(await mcpStatus(deps, second.body.key)).toBe(401);
    expect((await me(deps, "GET")).body).toEqual({ key: null });
  });

  it("status shows only the date, and other members' keys are untouched", async () => {
    const { deps, profiles, credentials } = makeDeps();
    await seedProfile(profiles);
    const other = await seedKey(deps, "user-2");
    await seedKey(deps, "user-1"); // issued by the operator CLI
    expect((await me(deps, "GET")).body).toEqual({ key: { createdAt: "2026-01-01T00:00:00.000Z" } });
    await me(deps, "POST");
    await me(deps, "DELETE");
    expect(await credentials.findUserId(hashToken(other))).toBe("user-2");
  });

  it("needs a finished profile to create a key", async () => {
    const { deps, credentials } = makeDeps();
    expect((await me(deps, "POST")).status).toBe(409);
    expect(await credentials.get("user-1")).toBeNull();
  });
});
