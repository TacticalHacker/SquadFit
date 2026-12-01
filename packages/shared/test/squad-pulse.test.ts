import { describe, expect, it } from "vitest";
import { TRAINING_NOW_MINUTES, memberPulse, orderPulse } from "../src/domain/squad-pulse";

const NOW = new Date("2026-12-01T10:00:00.000Z"); // 15:30 IST
const tz = "Asia/Kolkata";
const stats = (lastWorkoutDate: string | null, at?: string) => ({ lastWorkoutDate, lastDone: at ? { at, date: lastWorkoutDate! } : null });

describe("memberPulse", () => {
  it("trained today uses the member's own date; training now needs the opt-in and the 45-minute window", () => {
    const recent = new Date(NOW.getTime() - (TRAINING_NOW_MINUTES - 1) * 60_000).toISOString();
    expect(memberPulse({ timezone: tz, showTrainingNow: true }, stats("2026-12-01", recent), NOW)).toMatchObject({ trainedToday: true, trainingNow: true });
    expect(memberPulse({ timezone: tz, showTrainingNow: false }, stats("2026-12-01", recent), NOW)).toMatchObject({ trainedToday: true, trainingNow: false });
    const old = new Date(NOW.getTime() - TRAINING_NOW_MINUTES * 60_000).toISOString();
    expect(memberPulse({ timezone: tz, showTrainingNow: true }, stats("2026-12-01", old), NOW).trainingNow).toBe(false);
    // At 10:00 UTC it is still 30 Nov in Pago Pago (UTC−11) but 1 Dec in India.
    expect(memberPulse({ timezone: "Pacific/Pago_Pago", showTrainingNow: false }, stats("2026-11-30"), NOW).trainedToday).toBe(true);
    expect(memberPulse({ timezone: tz, showTrainingNow: false }, stats("2026-11-30"), NOW).trainedToday).toBe(false);
    expect(memberPulse({ timezone: tz, showTrainingNow: true }, null, NOW)).toEqual({ trainedToday: false, trainingNow: false, lastAt: null });
  });
});

describe("orderPulse", () => {
  it("you first, then training now, trained today (latest first), not yet by name", () => {
    const row = (id: string, isYou: boolean, trainedToday: boolean, trainingNow: boolean, lastAt: string | null) => ({ id, displayName: id, isYou, trainedToday, trainingNow, lastAt });
    const ordered = orderPulse([
      row("zed", false, false, false, null),
      row("amy", false, false, false, null),
      row("old", false, true, false, "2026-12-01T03:00:00Z"),
      row("new", false, true, false, "2026-12-01T05:00:00Z"),
      row("now", false, true, true, "2026-12-01T09:50:00Z"),
      row("me", true, false, false, null),
    ]);
    expect(ordered.map((r) => r.id)).toEqual(["me", "now", "new", "old", "amy", "zed"]);
  });
});
