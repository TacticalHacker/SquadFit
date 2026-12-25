import { describe, expect, it } from "vitest";
import { LabTrendLine } from "./lab-trend";

describe("LabTrendLine (feature 044)", () => {
  it("spaces readings by real time and puts higher values higher", () => {
    const line = new LabTrendLine([
      { date: "2026-01-01", value: 10 },
      { date: "2026-01-11", value: 30 },
      { date: "2026-02-10", value: 20 },
    ]);
    expect(line.points.map((p) => [p.x, p.y])).toEqual([[0, 100], [25, 0], [100, 50]]);
  });

  it("centres a flat line", () => {
    expect(new LabTrendLine([{ date: "2026-01-01", value: 5 }, { date: "2026-02-01", value: 5 }]).polyline()).toBe("0,50 100,50");
  });
});
