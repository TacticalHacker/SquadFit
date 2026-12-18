import { describe, expect, it } from "vitest";
import { handle as getWrapped } from "../src/handlers/squad-wrapped-get";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";

type D = Parameters<typeof getWrapped>[1];

const wrapped = (deps: D, opts: Parameters<typeof makeEvent>[0] = {}) => getWrapped(makeEvent({ sub: "user-1", ...opts }), deps).then(parse);
const asAdmin = { groups: "[admin]", queryStringParameters: { preview: "1" } };

/** The last minute of 29 Dec and the first of 30 Dec, squad time (Asia/Kolkata). */
const CLOSED = "2026-12-29T18:29:00.000Z";
const OPEN = "2026-12-29T18:30:00.000Z";

async function squad(now = CLOSED) {
  const ctx = makeDeps(now);
  await seedProfile(ctx.profiles, "user-1", "Asia/Kolkata", "alice");
  return ctx;
}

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

  it("needs a profile", async () => {
    const { deps } = makeDeps(OPEN);
    expect(await wrapped(deps)).toMatchObject({ status: 409, body: { error: { code: "PROFILE_REQUIRED" } } });
  });
});
