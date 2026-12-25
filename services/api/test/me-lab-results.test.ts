import { describe, expect, it } from "vitest";
import { route } from "../src/handlers/me-get";
import { LabReportService } from "../src/lib/lab-reports";
import { makeDeps, makeEvent, parse } from "./fakes";

// Made-up numbers only: no real member's results belong in the repo.
describe("GET /me/lab-results (feature 044)", () => {
  it("returns the caller's own trends and nothing of another member's", async () => {
    const { deps } = makeDeps("2026-12-23T04:00:00.000Z");
    const labs = new LabReportService(deps.labReports, undefined, deps.now, { info: () => {}, error: () => {} });
    await labs.logReport("user-1", "2026-12-23", { date: "2026-06-01", markers: [{ key: "hdl", value: 45 }] });
    await labs.logReport("user-1", "2026-12-23", { date: "2026-12-20", markers: [{ key: "hdl", value: 50 }] });
    const get = async (sub: string) => parse(await route({ ...makeEvent({ sub }), routeKey: "GET /me/lab-results" }, deps));

    const own = await get("user-1");
    expect(own.status).toBe(200);
    expect(own.body.markers).toEqual([expect.objectContaining({ key: "hdl", change: 5, latest: { date: "2026-12-20", value: 50 } })]);
    expect((await get("user-2")).body).toMatchObject({ reportCount: 0, markers: [] });
  });
});
