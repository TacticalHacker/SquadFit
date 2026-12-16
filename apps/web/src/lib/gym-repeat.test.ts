import { describe, expect, it } from "vitest";
import { pickRepeatSession } from "./gym-repeat";

const ex = (id: string, group: "chest" | "back" | "legs", last: string | null, entry = false) => ({
  exerciseId: id,
  name: id,
  group,
  kind: "strength" as const,
  entry: entry ? ({ sets: [{ setNumber: 1, weightKg: 60, reps: 8, completed: true }], minutes: 3 } as never) : null,
  last: last ? { date: last, sets: null, minutes: 0, inclinePct: null, speedKmh: null, distanceKm: null, top: { weightKg: 70, reps: 12 } } : null,
});

describe("pickRepeatSession", () => {
  it("prefers this weekday's usual group, else the latest session", () => {
    // 2026-12-02 is a Wednesday; 2026-11-25 was too (legs); 2026-11-30 is the latest (back).
    const list = [ex("sq", "legs", "2026-11-25"), ex("row", "back", "2026-11-30"), ex("pull", "back", "2026-11-30")];
    expect(pickRepeatSession(list, "2026-12-02")).toMatchObject({ date: "2026-11-25", group: "legs" });
    expect(pickRepeatSession(list.slice(1), "2026-12-02")).toMatchObject({ date: "2026-11-30", group: "back" });
    expect(pickRepeatSession([], "2026-12-02")).toBeNull();
  });
});
