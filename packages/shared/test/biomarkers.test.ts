import { describe, expect, it } from "vitest";
import { BIOMARKER_KEYS, LabSummaryBuilder, MARKER_CATALOGUE, MarkerCatalogue, normalizeUnit, type LabReport } from "../src/domain/biomarkers";

// Made-up numbers only: no real member's results belong in the repo.

describe("MarkerCatalogue", () => {
  it("lists every key once, with a unit and a group", () => {
    const keys = MARKER_CATALOGUE.all().map((d) => d.key);
    expect(keys).toEqual([...BIOMARKER_KEYS]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(MARKER_CATALOGUE.all().filter((d) => d.group === "core").map((d) => d.key)).toEqual([
      "uric_acid", "ldl", "hdl", "non_hdl", "total_cholesterol", "triglycerides", "hba1c", "fasting_glucose",
    ]);
    expect(MARKER_CATALOGUE.all().filter((d) => d.group === "safety")).toHaveLength(6);
    expect(MARKER_CATALOGUE.all().filter((d) => d.group === "optional")).toHaveLength(8);
  });

  it("accepts known markers, stores the catalogue unit and rounds to 3 decimals", () => {
    const r = MARKER_CATALOGUE.validate([
      { key: "ldl", value: 111.11119 },
      { key: "hba1c", value: 5.1, unit: "%" },
    ]);
    expect(r).toEqual({ ok: true, markers: { ldl: { value: 111.111, unit: "mg/dL" }, hba1c: { value: 5.1, unit: "%" } } });
  });

  it("treats micro spellings and listed aliases as the same unit", () => {
    expect(normalizeUnit(" µIU/mL ")).toBe("uiu/ml");
    expect(MARKER_CATALOGUE.validate([{ key: "tsh", value: 1.5, unit: "uIU/ml" }]).ok).toBe(true);
    expect(MARKER_CATALOGUE.validate([{ key: "tsh", value: 1.5, unit: "mIU/L" }]).ok).toBe(true);
    expect(MARKER_CATALOGUE.validate([{ key: "alt_sgpt", value: 20, unit: "IU/L" }]).ok).toBe(true);
    expect(MARKER_CATALOGUE.validate([{ key: "t4_total", value: 7, unit: "mcg/dL" }]).ok).toBe(true);
  });

  it("refuses other units, out-of-range values, repeats and unknown keys, naming the marker but not the value", () => {
    const r = MARKER_CATALOGUE.validate([
      { key: "fasting_glucose", value: 5.2, unit: "mmol/L" },
      { key: "hdl", value: 9999 },
      { key: "ldl", value: 100 },
      { key: "ldl", value: 101 },
      { key: "sodium" as never, value: 140 },
    ]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toEqual([
      "fasting_glucose: unit must be mg/dL; convert the value first",
      "hdl: value must be between 5 and 200 mg/dL",
      "ldl: listed more than once",
      "sodium: not a SquadFit marker",
    ]);
    expect(r.problems.join(" ")).not.toContain("9999");
  });

  it("refuses an empty report and non-finite values", () => {
    expect(MARKER_CATALOGUE.validate([]).ok).toBe(false);
    expect(MARKER_CATALOGUE.validate([{ key: "ldl", value: Number.NaN }]).ok).toBe(false);
  });

  it("can be built with another list (constructor injection)", () => {
    const tiny = new MarkerCatalogue([{ ...MARKER_CATALOGUE.get("hdl")!, min: 1, max: 2 }]);
    expect(tiny.isKnown("hdl")).toBe(true);
    expect(tiny.isKnown("ldl")).toBe(false);
    expect(tiny.validate([{ key: "hdl", value: 3 }]).ok).toBe(false);
  });
});

describe("LabSummaryBuilder", () => {
  const reports: LabReport[] = [
    { date: "2026-09-01", updatedAt: "t", markers: { total_cholesterol: { value: 180, unit: "mg/dL" }, hdl: { value: 45, unit: "mg/dL" }, triglycerides: { value: 90, unit: "mg/dL" } } },
    // Given out of order on purpose.
    { date: "2026-12-01", updatedAt: "t", markers: { hdl: { value: 50, unit: "mg/dL" }, ldl: { value: 120, unit: "mg/dL" } } },
    { date: "2026-06-01", updatedAt: "t", markers: { hdl: { value: 40, unit: "mg/dL" } } },
  ];

  it("builds latest, previous and change per marker in catalogue order", () => {
    const s = new LabSummaryBuilder().build(reports);
    expect(s.reportCount).toBe(3);
    expect(s.firstDate).toBe("2026-06-01");
    expect(s.lastDate).toBe("2026-12-01");
    expect(s.markers.map((m) => m.key)).toEqual(["ldl", "hdl", "total_cholesterol", "triglycerides"]);
    const hdl = s.markers.find((m) => m.key === "hdl")!;
    expect(hdl.latest).toEqual({ date: "2026-12-01", value: 50 });
    expect(hdl.previous).toEqual({ date: "2026-09-01", value: 45 });
    expect(hdl.change).toBe(5);
    expect(hdl.points).toHaveLength(3);
    expect(s.markers.find((m) => m.key === "ldl")!.change).toBeNull();
  });

  it("computes ratios from the newest report that has both values", () => {
    const s = new LabSummaryBuilder().build(reports);
    // The December report has HDL but no total cholesterol or triglycerides, so September is used.
    expect(s.ratios.tcHdl).toEqual({ value: 4, date: "2026-09-01" });
    expect(s.ratios.tgHdl).toEqual({ value: 2, date: "2026-09-01" });
  });

  it("limits to the markers asked for, and is empty without reports", () => {
    expect(new LabSummaryBuilder().build(reports, ["ldl"]).markers.map((m) => m.key)).toEqual(["ldl"]);
    expect(new LabSummaryBuilder().build([])).toEqual({ reportCount: 0, firstDate: null, lastDate: null, markers: [], ratios: { tcHdl: null, tgHdl: null } });
  });
});
