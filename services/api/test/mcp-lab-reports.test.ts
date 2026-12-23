import { describe, expect, it } from "vitest";
import { InMemoryLabReportRepo, makeDeps, seedProfile } from "./fakes";
import { callTool, seedKey, toolText } from "./mcp-helpers";
import { LabReportService, type LineLogger } from "../src/lib/lab-reports";

// Made-up numbers only: no real member's results belong in the repo.

const report = (date: string) => ({
  date,
  markers: [
    { key: "total_cholesterol", value: 200, unit: "mg/dL" },
    { key: "hdl", value: 50 },
    { key: "triglycerides", value: 100 },
    { key: "hba1c", value: 5.2, unit: "%" },
  ],
});

describe("MCP lab report tools (feature 039)", () => {
  it("logs a report as the key's member, merges a second send and reads it back with ratios", async () => {
    const { deps, profiles, labReports } = makeDeps("2026-12-23T04:00:00.000Z");
    await seedProfile(profiles);
    const token = await seedKey(deps);

    const saved = toolText(await callTool(deps, token, "log_lab_report", report("2026-12-20")));
    expect(saved.isError).toBe(false);
    const out = JSON.parse(saved.text);
    expect(out.report.markers.map((m: { key: string }) => m.key)).toEqual(["hdl", "total_cholesterol", "triglycerides", "hba1c"]);
    expect(out.summary.ratios).toEqual({ tcHdl: { value: 4, date: "2026-12-20" }, tgHdl: { value: 2, date: "2026-12-20" } });

    // A second send for the same date adds and replaces markers; the others stay.
    await callTool(deps, token, "log_lab_report", { date: "2026-12-20", markers: [{ key: "hdl", value: 40 }, { key: "vitamin_d", value: 30 }] });
    const stored = await labReports.get("user-1", "2026-12-20");
    expect(stored?.markers).toMatchObject({ hdl: { value: 40, unit: "mg/dL" }, vitamin_d: { value: 30, unit: "ng/mL" }, hba1c: { value: 5.2, unit: "%" } });
    expect(Object.keys(stored!.markers)).toHaveLength(5);

    // Older lab dates are fine (no edit window); read returns oldest first with trends.
    await callTool(deps, token, "log_lab_report", { date: "2026-06-01", markers: [{ key: "hdl", value: 35 }] });
    const read = JSON.parse(toolText(await callTool(deps, token, "get_lab_markers", { markers: ["hdl"] })).text);
    expect(read.reports.map((r: { date: string }) => r.date)).toEqual(["2026-06-01", "2026-12-20"]);
    expect(read.summary.markers).toEqual([
      expect.objectContaining({ key: "hdl", latest: { date: "2026-12-20", value: 40 }, previous: { date: "2026-06-01", value: 35 }, change: 5 }),
    ]);

    const since = JSON.parse(toolText(await callTool(deps, token, "get_lab_markers", { since: "2026-12-01" })).text);
    expect(since.reports.map((r: { date: string }) => r.date)).toEqual(["2026-12-20"]);
  });

  it("refuses unknown markers, wrong units and future dates without saving anything", async () => {
    const { deps, profiles, labReports } = makeDeps("2026-12-23T04:00:00.000Z");
    await seedProfile(profiles);
    const token = await seedKey(deps);

    const unknown = toolText(await callTool(deps, token, "log_lab_report", { date: "2026-12-20", markers: [{ key: "sodium", value: 140 }] }));
    expect(unknown.isError).toBe(true);
    const unit = toolText(await callTool(deps, token, "log_lab_report", { date: "2026-12-20", markers: [{ key: "fasting_glucose", value: 5.1, unit: "mmol/L" }] }));
    expect(unit.isError).toBe(true);
    expect(unit.text).toContain("fasting_glucose: unit must be mg/dL");
    const future = toolText(await callTool(deps, token, "log_lab_report", report("2026-12-24")));
    expect(future.isError).toBe(true);
    expect(future.text).toContain("after today");
    expect(labReports.items.size).toBe(0);
  });

  it("removes listed markers, then the whole report", async () => {
    const { deps, profiles, labReports } = makeDeps("2026-12-23T04:00:00.000Z");
    await seedProfile(profiles);
    const token = await seedKey(deps);
    await callTool(deps, token, "log_lab_report", report("2026-12-20"));

    const some = toolText(await callTool(deps, token, "delete_lab_report", { date: "2026-12-20", markers: ["hba1c"] }));
    expect(some.isError).toBe(false);
    expect(Object.keys((await labReports.get("user-1", "2026-12-20"))!.markers).sort()).toEqual(["hdl", "total_cholesterol", "triglycerides"]);

    const all = toolText(await callTool(deps, token, "delete_lab_report", { date: "2026-12-20" }));
    expect(all.isError).toBe(false);
    expect(await labReports.get("user-1", "2026-12-20")).toBeNull();

    const missing = toolText(await callTool(deps, token, "delete_lab_report", { date: "2026-12-20" }));
    expect(missing.isError).toBe(true);
  });

  it("is owner-only: another member's key never sees or changes the reports", async () => {
    const { deps, profiles, labReports } = makeDeps("2026-12-23T04:00:00.000Z");
    await seedProfile(profiles, "user-1", "Asia/Kolkata", "alice");
    await seedProfile(profiles, "user-2", "America/New_York", "bob");
    const alice = await seedKey(deps, "user-1");
    const bob = await seedKey(deps, "user-2");
    await callTool(deps, alice, "log_lab_report", report("2026-12-20"));

    const bobRead = JSON.parse(toolText(await callTool(deps, bob, "get_lab_markers", {})).text);
    expect(bobRead.reports).toEqual([]);
    expect(bobRead.summary.reportCount).toBe(0);
    const bobContext = JSON.parse(toolText(await callTool(deps, bob, "get_full_context", {})).text);
    expect(bobContext.biomarkers).toBeNull();

    // A stray userId is ignored: the write lands on the key's own member.
    await callTool(deps, bob, "log_lab_report", { ...report("2026-12-21"), userId: "user-1" });
    await callTool(deps, bob, "delete_lab_report", { date: "2026-12-20", userId: "user-1" });
    expect(await labReports.get("user-1", "2026-12-20")).not.toBeNull();
    expect(await labReports.get("user-1", "2026-12-21")).toBeNull();
    expect(await labReports.get("user-2", "2026-12-21")).not.toBeNull();
  });

  it("get_full_context carries the member's own summary with computed ratios", async () => {
    const { deps, profiles } = makeDeps("2026-12-23T04:00:00.000Z");
    await seedProfile(profiles);
    const token = await seedKey(deps);
    expect(JSON.parse(toolText(await callTool(deps, token, "get_full_context", {})).text).biomarkers).toBeNull();

    await callTool(deps, token, "log_lab_report", report("2026-12-20"));
    const ctx = JSON.parse(toolText(await callTool(deps, token, "get_full_context", {})).text);
    expect(ctx.biomarkers).toMatchObject({ reportCount: 1, lastDate: "2026-12-20", ratios: { tcHdl: { value: 4 }, tgHdl: { value: 2 } } });
  });
});

describe("LabReportService", () => {
  it("logs counts and timings only, each value in [ ] behind the [lab-reports] tag", async () => {
    const lines: string[] = [];
    const log: LineLogger = { info: (l) => lines.push(l), error: (l) => lines.push(l) };
    const service = new LabReportService(new InMemoryLabReportRepo(), undefined, () => new Date("2026-12-23T04:00:00.000Z"), log);
    const r = await service.logReport("user-1", "2026-12-23", { date: "2026-12-20", markers: [{ key: "ldl", value: 123.4 }] });
    expect(r.ok).toBe(true);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[lab-reports\] saved report with \[1\] markers sent, \[1\] on report, attempt \[1\] in \[\d+\]ms$/);
    expect(lines.join(" ")).not.toMatch(/123\.4|ldl|2026-12-20|user-1/);
  });

  it("retries once when another write lands first", async () => {
    const repo = new InMemoryLabReportRepo();
    let first = true;
    const racing = Object.assign(Object.create(repo) as InMemoryLabReportRepo, {
      save: async (item: Parameters<InMemoryLabReportRepo["save"]>[0], expected: string | null) => {
        if (first) {
          first = false;
          await repo.save({ ...item, markers: { hdl: { value: 44, unit: "mg/dL" } }, updatedAt: "2026-12-23T03:00:00.000Z" }, null);
          return false;
        }
        return repo.save(item, expected);
      },
    });
    const service = new LabReportService(racing, undefined, () => new Date("2026-12-23T04:00:00.000Z"), { info: () => {}, error: () => {} });
    const r = await service.logReport("user-1", "2026-12-23", { date: "2026-12-20", markers: [{ key: "ldl", value: 120 }] });
    expect(r.ok).toBe(true);
    expect((await repo.get("user-1", "2026-12-20"))?.markers).toEqual({ hdl: { value: 44, unit: "mg/dL" }, ldl: { value: 120, unit: "mg/dL" } });
  });
});
