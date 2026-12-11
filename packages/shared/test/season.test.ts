import { describe, expect, it } from "vitest";
import { seasonFor } from "../src";

describe("seasonFor", () => {
  it("is off on 30 November", () => {
    expect(seasonFor("2026-11-30")).toEqual({ phase: null, greeting: null });
  });

  it("counts down in the Christmas phase", () => {
    expect(seasonFor("2026-12-11")).toEqual({ phase: "christmas", greeting: { kind: "countdown", year: 2026, daysLeft: 20 } });
  });

  it("greets Christmas on 25 December", () => {
    expect(seasonFor("2026-12-25")).toEqual({ phase: "christmas", greeting: { kind: "christmas" } });
  });

  it("switches to the New Year phase on 27 December", () => {
    expect(seasonFor("2026-12-27")).toEqual({ phase: "new_year", greeting: { kind: "countdown", year: 2026, daysLeft: 4 } });
  });

  it("marks the last day of the year", () => {
    expect(seasonFor("2026-12-31")).toEqual({ phase: "new_year", greeting: { kind: "year_end", year: 2026 } });
  });

  it("greets the new year on 1 January", () => {
    expect(seasonFor("2027-01-01")).toEqual({ phase: "new_year", greeting: { kind: "new_year", year: 2027 } });
  });

  it("is off again on 2 January", () => {
    expect(seasonFor("2027-01-02")).toEqual({ phase: null, greeting: null });
  });
});
