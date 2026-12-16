import { describe, expect, it } from "vitest";
import {
  autosaveFor,
  commitTyped,
  drawerReducer,
  drawerToBody,
  drawerTotals,
  initDrawer,
  mergeSaveResults,
  pendingCount,
  resolveDrawer,
  syncBody,
  type DrawerState,
} from "../src/domain/gym-drawer";
import type { GymSaveResult } from "../src/contracts/gym";

const strength = { kind: "strength" as const };
const cardio = { kind: "cardio" as const, rateMinutes: 20, rateCalories: 140 };
const saved = (weightKg: number, reps: number, n = 3, completed = true) =>
  Array.from({ length: n }, (_, i) => ({ setNumber: i + 1, weightKg, reps, completed }));

const run = (s: DrawerState, ...actions: Parameters<typeof drawerReducer>[1][]) => actions.reduce(drawerReducer, s);

describe("initDrawer", () => {
  it("defaults to 3 × 10 × 0 kg", () => {
    const s = initDrawer({ exercise: strength });
    expect(s.rows).toEqual([0, 1, 2].map(() => ({ weightKg: 0, reps: 10, completed: false, repsEdited: false, touched: false })));
    expect(s.defaultReps).toBe(10);
    expect(s.dirty).toBe(false);
  });

  it("pre-fills from last time, nothing completed, nothing edited", () => {
    const s = initDrawer({ exercise: strength, last: { sets: saved(80, 8, 4) } });
    expect(s.rows).toHaveLength(4);
    expect(s.rows.every((r) => r.weightKg === 80 && r.reps === 8 && !r.completed && !r.repsEdited)).toBe(true);
    expect(s.defaultReps).toBe(8);
  });

  it("a saved entry wins over last time and keeps ticks", () => {
    const s = initDrawer({ exercise: strength, entry: { sets: saved(60, 10, 2) }, last: { sets: saved(80, 8, 2) } });
    expect(s.rows).toHaveLength(2);
    expect(s.rows[0]).toMatchObject({ weightKg: 60, reps: 10, completed: true });
  });

  it("reopened after saving some sets, last time's remaining sets come back as untouched prefills", () => {
    const last = { sets: [...saved(80, 8, 2), { setNumber: 3, weightKg: 85, reps: 6, completed: true }] };
    const s = initDrawer({ exercise: strength, entry: { sets: saved(82.5, 8, 1) }, last });
    expect(s.rows.map((r) => [r.weightKg, r.reps, r.completed, r.touched])).toEqual([
      [82.5, 8, true, true],
      [80, 8, false, false],
      [85, 6, false, false],
    ]);
    // Never pending and never saved unless ticked or edited (feature 025).
    expect(pendingCount(s)).toBe(0);
    expect(resolveDrawer(s, "draft").rows).toHaveLength(1);
  });

  it("a draft wins over everything", () => {
    const draft = run(initDrawer({ exercise: strength }), { type: "addSet" });
    const s = initDrawer({ exercise: strength, draft, entry: { sets: saved(60, 10, 2) } });
    expect(s).toBe(draft);
  });

  it("treadmill: incline and speed come from last time, start at a default on first tap, and go in the body only when set", () => {
    const s = initDrawer({ exercise: cardio, last: { minutes: 30, inclinePct: 12, speedKmh: 5.5 } });
    expect(drawerToBody(s)).toEqual({ minutes: 30, inclinePct: 12, speedKmh: 5.5 });
    const fresh = initDrawer({ exercise: cardio });
    expect(drawerToBody(fresh)).toEqual({ minutes: 20 });
    expect(drawerReducer(fresh, { type: "incline", delta: 1 }).inclinePct).toBe(10);
    expect(drawerReducer(s, { type: "incline", delta: 1 }).inclinePct).toBe(12.5);
    expect(drawerReducer(s, { type: "setIncline", value: 40 }).inclinePct).toBe(15);
  });

  it("outdoor: distance comes from last time, starts at 3 km, steps on the 0.5 km grid and previews pace calories", () => {
    const walk = { kind: "cardio" as const, rateMinutes: 20, rateCalories: 90, distance: true, bodyWeightKg: 75 };
    const s = initDrawer({ exercise: walk, last: { minutes: 51, distanceKm: 4.04 } });
    expect(drawerToBody(s)).toEqual({ minutes: 51, distanceKm: 4.04 });
    expect(drawerTotals(s, walk)).toEqual({ volumeKg: null, minutes: 51, calories: 218 });
    const fresh = initDrawer({ exercise: walk });
    expect(drawerToBody(fresh)).toEqual({ minutes: 20 });
    expect(drawerReducer(fresh, { type: "distance", delta: 1 }).distanceKm).toBe(3);
    expect(drawerReducer(s, { type: "distance", delta: 1 }).distanceKm).toBe(4.5);
    expect(drawerReducer(s, { type: "distance", delta: -1 }).distanceKm).toBe(4);
    expect(drawerReducer(s, { type: "setDistance", value: 500 }).distanceKm).toBe(150);
    expect(drawerReducer(s, { type: "setDistance", value: null }).distanceKm).toBeNull();
    expect(commitTyped("distance", "4.04")).toEqual({ ok: true, value: 4.04 });
  });

  it("cardio starts at 20 minutes or last time's minutes", () => {
    expect(initDrawer({ exercise: cardio }).minutes).toBe(20);
    expect(initDrawer({ exercise: cardio, last: { minutes: 35 } }).minutes).toBe(35);
    expect(initDrawer({ exercise: cardio, entry: { minutes: 25 }, last: { minutes: 35 } }).minutes).toBe(25);
  });
});

describe("drawerReducer", () => {
  it("addSet copies the last row (incl. edited state), not completed, max 20", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "setWeight", index: 2, value: 80 }, { type: "setReps", index: 2, value: 8 }, { type: "toggleDone", index: 2 });
    s = drawerReducer(s, { type: "addSet" });
    expect(s.rows[3]).toEqual({ weightKg: 80, reps: 8, completed: false, repsEdited: true, touched: true });
    for (let i = 0; i < 30; i++) s = drawerReducer(s, { type: "addSet" });
    expect(s.rows).toHaveLength(20);
  });

  it("removeSet drops the last row, min 1", () => {
    let s = initDrawer({ exercise: strength });
    s = run(s, { type: "removeSet" }, { type: "removeSet" }, { type: "removeSet" });
    expect(s.rows).toHaveLength(1);
  });

  it("default reps updates only rows the member did not edit", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "setWeight", index: 2, value: 80 }, { type: "setReps", index: 2, value: 8 }, { type: "addSet" });
    s = run(s, { type: "defaultReps", delta: 1 }, { type: "defaultReps", delta: 1 });
    expect(s.defaultReps).toBe(12);
    expect(s.rows.map((r) => r.reps)).toEqual([12, 12, 8, 8]);
    s = drawerReducer(s, { type: "setDefaultReps", value: 5 });
    expect(s.rows.map((r) => r.reps)).toEqual([5, 5, 8, 8]);
  });

  it("default reps stays within 1–100", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "setDefaultReps", value: 1 }, { type: "defaultReps", delta: -1 });
    expect(s.defaultReps).toBe(1);
    s = run(s, { type: "setDefaultReps", value: 100 }, { type: "defaultReps", delta: 1 });
    expect(s.defaultReps).toBe(100);
  });

  it("weight moves by 2.5 within 0–500", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "weight", index: 0, delta: 1 }, { type: "weight", index: 0, delta: 1 });
    expect(s.rows[0]!.weightKg).toBe(5);
    s = run(s, { type: "weight", index: 0, delta: -1 }, { type: "weight", index: 0, delta: -1 }, { type: "weight", index: 0, delta: -1 });
    expect(s.rows[0]!.weightKg).toBe(0);
    s = run(s, { type: "setWeight", index: 0, value: 499 }, { type: "weight", index: 0, delta: 1 });
    expect(s.rows[0]!.weightKg).toBe(500);
  });

  it("weight steps 2.5 kg, 5 kg on a stack; off-step values snap (feature 029)", () => {
    const step = (w: number, delta: 1 | -1, equipment?: "cable") =>
      run(initDrawer({ exercise: { ...strength, equipmentOptions: ["cable"], defaultEquipment: "cable" } }), { type: "setWeight", index: 0, value: w }, { type: "weight", index: 0, delta }).rows[0]!.weightKg;
    const plain = (w: number) => run(initDrawer({ exercise: strength }), { type: "setWeight", index: 0, value: w }, { type: "weight", index: 0, delta: 1 }).rows[0]!.weightKg;
    expect([plain(25), plain(27.5)]).toEqual([27.5, 30]);
    expect([step(25, 1), step(27.5, 1), step(27.5, -1)]).toEqual([30, 30, 25]);
  });

  it("changes the chip for unticked sets only; one arm only on dumbbell and cable (feature 029)", () => {
    const curl = { ...strength, equipmentOptions: ["dumbbell", "barbell"] as const, defaultEquipment: "dumbbell" as const };
    const s = run(initDrawer({ exercise: curl }), { type: "toggleDone", index: 0 }, { type: "equipment", value: "barbell" }, { type: "oneArm", value: true });
    expect(s.rows.map((r) => r.equipment)).toEqual(["dumbbell", "barbell", "barbell"]);
    expect(s.oneArm).toBe(false);
  });

  it("reps move by 1 within 1–100 and mark the row edited", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "reps", index: 1, delta: -1 });
    expect(s.rows[1]).toMatchObject({ reps: 9, repsEdited: true });
    s = run(s, { type: "setReps", index: 1, value: 1 }, { type: "reps", index: 1, delta: -1 });
    expect(s.rows[1]!.reps).toBe(1);
  });

  it("toggles completion and flips dirty", () => {
    const s0 = initDrawer({ exercise: strength });
    const s1 = drawerReducer(s0, { type: "toggleDone", index: 0 });
    expect(s1.rows[0]!.completed).toBe(true);
    expect(s1.dirty).toBe(true);
    expect(drawerReducer(s1, { type: "toggleDone", index: 0 }).rows[0]!.completed).toBe(false);
  });

  it("cardio minutes move by 5 within 1–600", () => {
    let s = run(initDrawer({ exercise: cardio }), { type: "minutes", delta: 1 });
    expect(s.minutes).toBe(25);
    s = run(s, { type: "setMinutes", value: 3 }, { type: "minutes", delta: -1 });
    expect(s.minutes).toBe(1);
  });
});

describe("commitTyped", () => {
  it("validates typed values with the shared parsers", () => {
    expect(commitTyped("weight", "62.3")).toEqual({ ok: false, message: expect.any(String) });
    expect(commitTyped("weight", "62,5")).toEqual({ ok: true, value: 62.5 });
    expect(commitTyped("reps", "0").ok).toBe(false);
    expect(commitTyped("reps", "12")).toEqual({ ok: true, value: 12 });
    expect(commitTyped("minutes", "45")).toEqual({ ok: true, value: 45 });
  });
});

describe("body and totals", () => {
  it("strength body numbers sets 1..n; totals match gymTotals", () => {
    const s = initDrawer({ exercise: strength, last: { sets: saved(80, 8) } });
    expect(drawerToBody(s)).toEqual({ sets: saved(80, 8, 3, false) });
    expect(drawerTotals(s, strength)).toEqual({ volumeKg: 0, minutes: 0, calories: 0 });
  });

  it("cardio body is minutes; totals use the rate", () => {
    const s = initDrawer({ exercise: cardio, last: { minutes: 25 } });
    expect(drawerToBody(s)).toEqual({ minutes: 25 });
    expect(drawerTotals(s, cardio)).toEqual({ volumeKg: null, minutes: 25, calories: 175 });
  });
});

describe("unticked sets (feature 025)", () => {
  const prefilled = () => initDrawer({ exercise: strength, last: { sets: saved(80, 8) } });

  it("untouched prefills are never pending and never saved", () => {
    const s = prefilled();
    expect(pendingCount(s)).toBe(0);
    expect(resolveDrawer(s, "draft").rows).toEqual([]);
  });

  it("an edited, unticked row is pending: done ticks it, draft keeps it, discard drops it but keeps ticked rows", () => {
    const s = run(prefilled(), { type: "weight", index: 0, delta: 1 }, { type: "toggleDone", index: 1 });
    expect(pendingCount(s)).toBe(1);
    expect(resolveDrawer(s, "done").rows.map((r) => r.completed)).toEqual([true, true]);
    expect(resolveDrawer(s, "draft").rows.map((r) => r.completed)).toEqual([false, true]);
    // Set 1 went up and the untouched sets at the same weight followed it (fill-down).
    expect(resolveDrawer(s, "discard").rows.map((r) => [r.weightKg, r.completed])).toEqual([[82.5, true]]);
  });

  it("rows from a saved entry, and rows in older drafts without the flag, count as the member's own", () => {
    expect(pendingCount(initDrawer({ exercise: strength, entry: { sets: saved(60, 10, 2, false) } }))).toBe(2);
    const old = { ...prefilled(), rows: [{ weightKg: 80, reps: 8, completed: false, repsEdited: false }] };
    expect(pendingCount(old)).toBe(1);
  });
});

describe("fill-down", () => {
  it("a new exercise: weight and reps typed on set 1 fill the untouched sets below", () => {
    const s = run(initDrawer({ exercise: strength }), { type: "setWeight", index: 0, value: 60 }, { type: "setReps", index: 0, value: 8 });
    expect(s.rows.map((r) => [r.weightKg, r.reps])).toEqual([
      [60, 8],
      [60, 8],
      [60, 8],
    ]);
    // Filled rows stay app-filled: they count only once ticked or edited.
    expect(s.rows.map((r) => r.touched)).toEqual([true, false, false]);
  });

  it("stepping follows too, and only into later rows", () => {
    const s = run(initDrawer({ exercise: strength }), { type: "setWeight", index: 1, value: 40 }, { type: "weight", index: 1, delta: 1 });
    expect(s.rows.map((r) => r.weightKg)).toEqual([0, 42.5, 42.5]);
  });

  it("a pyramid from last time keeps its other weights", () => {
    const last = { sets: [60, 62.5, 65].map((w, i) => ({ setNumber: i + 1, weightKg: w, reps: 8, completed: true })) };
    const s = run(initDrawer({ exercise: strength, last }), { type: "setWeight", index: 0, value: 62.5 });
    expect(s.rows.map((r) => r.weightKg)).toEqual([62.5, 62.5, 65]);
  });

  it("never changes ticked rows or rows the member already set", () => {
    let s = run(initDrawer({ exercise: strength }), { type: "setWeight", index: 2, value: 50 }, { type: "toggleDone", index: 1 });
    s = run(s, { type: "setWeight", index: 0, value: 70 });
    expect(s.rows.map((r) => r.weightKg)).toEqual([70, 0, 50]);
  });
});

describe("removeSet", () => {
  it("never removes a ticked set", () => {
    const s = run(initDrawer({ exercise: strength }), { type: "toggleDone", index: 2 });
    expect(drawerReducer(s, { type: "removeSet" })).toBe(s);
  });
});

describe("tick saves the set (feature 031)", () => {
  const prefilled = () => initDrawer({ exercise: strength, last: { sets: saved(80, 8) } });
  const step = (s: DrawerState, a: Parameters<typeof drawerReducer>[1]) => [s, drawerReducer(s, a), a] as const;

  it("a tick, an untick and an edit of a ticked set save; edits of unticked rows and the chip don't", () => {
    const ticked = drawerReducer(prefilled(), { type: "toggleDone", index: 0 });
    expect(autosaveFor(...step(prefilled(), { type: "toggleDone", index: 0 }))).toBe(true);
    expect(autosaveFor(...step(ticked, { type: "toggleDone", index: 0 }))).toBe(true);
    expect(autosaveFor(...step(ticked, { type: "weight", index: 0, delta: 1 }))).toBe(true);
    expect(autosaveFor(...step(ticked, { type: "setReps", index: 0, value: 6 }))).toBe(true);
    expect(autosaveFor(...step(ticked, { type: "weight", index: 1, delta: 1 }))).toBe(false);
    expect(autosaveFor(...step(ticked, { type: "addSet" }))).toBe(false);
  });

  it("sends ticked rows and the member's own unticked rows, never untouched prefills", () => {
    const s = [{ type: "toggleDone", index: 0 }, { type: "setWeight", index: 2, value: 90 }] as const;
    const state = s.reduce<DrawerState>((acc, a) => drawerReducer(acc, a), prefilled());
    expect(syncBody(state)).toEqual({
      sets: [
        { setNumber: 1, weightKg: 80, reps: 8, completed: true },
        { setNumber: 2, weightKg: 90, reps: 8, completed: false },
      ],
    });
  });

  const result = (o: Partial<GymSaveResult>): GymSaveResult => ({
    date: "2026-12-10",
    editable: true,
    exerciseId: "gx-bench-press",
    entry: null,
    summary: { totalMinutes: 0, totalCalories: 0, entries: 0 } as unknown as GymSaveResult["summary"],
    prs: 0,
    streakDays: 0,
    raidKg: 0,
    league: null,
    program: null,
    ...o,
  });

  it("adds a drawer's saves up for one toast", () => {
    const a = result({ raidKg: 640, league: { added: 10, rank: 2, rankChanged: true }, program: { day: 9, countsNow: true, newlyCounted: true } });
    const b = result({ prs: 1, raidKg: 680, streakDays: 9, league: { added: 15, rank: 2, rankChanged: false }, program: { day: 9, countsNow: true, newlyCounted: false } });
    const m = mergeSaveResults(mergeSaveResults(null, a), b);
    expect(m).toMatchObject({ prs: 1, streakDays: 9, raidKg: 1320, league: { added: 25, rank: 2, rankChanged: true } });
    expect(m.program).toEqual({ day: 9, countsNow: true, newlyCounted: true });
  });

  it("no league movement stays null", () => {
    expect(mergeSaveResults(mergeSaveResults(null, result({})), result({})).league).toBeNull();
  });
});
