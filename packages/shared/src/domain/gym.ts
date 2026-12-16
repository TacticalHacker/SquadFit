import { z } from "zod";
import { caloriesFor, summarize, type Summary } from "./calories";
import { isEditableDay } from "./day";
import type { StoredEntry } from "./day-view";
import { equipmentStep, formatSetShort, matchDuplicate, openEquipment, presetOf, setVolumeTenths, type Alias, type Equipment, type ExerciseEquipment, type Preset, type SetEquipment } from "./equipment";
import type { PrBests } from "./pr";
import { DEFAULT_BODY_WEIGHT_KG } from "./profile";

/** Gym logger (feature 006). See specs/006-gym-set-logger/data-model.md. */

export const MUSCLE_GROUPS = ["chest", "back", "legs", "shoulders", "arms", "core", "cardio"] as const;
export const MuscleGroupSchema = z.enum(MUSCLE_GROUPS);
export type MuscleGroup = z.infer<typeof MuscleGroupSchema>;

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: "Chest",
  back: "Back",
  legs: "Legs",
  shoulders: "Shoulders",
  arms: "Arms",
  core: "Core",
  cardio: "Cardio",
};

export type ExerciseKind = "strength" | "cardio";

export interface GymExerciseDef {
  id: string;
  name: string;
  group: MuscleGroup;
  kind: ExerciseKind;
  /** Cardio only: calories per this many minutes (research R4). */
  rateMinutes?: number;
  rateCalories?: number;
  /** Treadmill cardio: entries may also log incline (%) and speed (km/h). */
  treadmill?: true;
  /** Outdoor cardio: entries may also log distance (km); calories then follow the pace and body weight. */
  distance?: true;
  /** Feature 015: added by an admin at runtime (not in code). */
  source?: "catalog";
  /** Feature 029: strength only. */
  equipment?: ExerciseEquipment;
  /** Feature 029: old names, for search and merging. */
  aliases?: readonly Alias[];
}

/**
 * Key for comparing and searching gym exercise names: case, spacing and punctuation are ignored, so
 * "EZ Bar Curl", "ez-bar curl" and "EZ-Bar  Curl" are the same exercise. Letters and digits of any script are kept.
 */
export const exerciseNameKey = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const GYM_MAX_SETS = 20;
export const GYM_MAX_OWN = 50;
export const GYM_MAX_WEIGHT = 500;
export const GYM_MAX_REPS = 100;
export const GYM_WEIGHT_STEP = 2.5;

/**
 * Weight stepper (feature 029): a fixed step per equipment. A typed value off the step (e.g. 27.5 on a 5 kg stack)
 * steps to the next multiple in that direction.
 */
export function stepWeight(current: number, direction: 1 | -1, equipment?: SetEquipment | null): number {
  const s = equipmentStep(equipment);
  const next = direction > 0 ? Math.floor(current / s + 1e-9) * s + s : Math.ceil(current / s - 1e-9) * s - s;
  return Math.min(GYM_MAX_WEIGHT, Math.max(0, next));
}
export const GYM_DEFAULT_SETS = 3;
export const GYM_DEFAULT_REPS = 10;
export const GYM_DEFAULT_CARDIO_MINUTES = 20;
export const GYM_CARDIO_STEP = 5;
/** 2.5 minutes per set at 6 kcal per minute (FR-013). */
export const MINUTES_PER_SET = 2.5;
export const KCAL_PER_SET = 15;
/** Rate snapshot stored on strength entries so they keep the 002 entry shape (6 kcal/min). Never used for gym math. */
export const STRENGTH_RATE = { rateMinutes: 5, rateCalories: 30 } as const;

const strength = (slug: string, name: string, group: MuscleGroup, options: readonly Equipment[], extra: { ask?: true; aliases?: readonly Alias[] } = {}): GymExerciseDef => ({
  id: `gx-${slug}`,
  name,
  group,
  kind: "strength",
  equipment: { options, default: options[0]!, ask: extra.ask === true },
  ...(extra.aliases ? { aliases: extra.aliases } : {}),
});
const oneArm = (name: string, equipment: Equipment): Alias => ({ name, equipment, oneArm: true });
const named = (name: string, equipment?: Equipment): Alias => ({ name, ...(equipment ? { equipment } : {}) });

/**
 * Built-in library (FR-001). Ids are never reused or renamed once shipped; merged ones live in MERGED_EXERCISES.
 * Feature 029: the equipment offered (first = default), `ask` where old logs may be per dumbbell or something else,
 * and old names.
 */
export const GYM_EXERCISES: readonly GymExerciseDef[] = [
  strength("bench-press", "Bench Press", "chest", ["barbell", "dumbbell", "machine"], {
    aliases: [named("Flat Dumbbell Press", "dumbbell"), named("Dumbbell Bench Press", "dumbbell"), named("Barbell Bench Press", "barbell"), named("Flat Bench Press")],
  }),
  strength("incline-dumbbell-press", "Incline Dumbbell Press", "chest", ["dumbbell"]),
  strength("cable-flyes", "Cable Flyes", "chest", ["cable"], { aliases: [oneArm("Single Arm Cable Fly", "cable")] }),
  strength("chest-dips", "Chest Dips", "chest", ["bodyweight", "machine"]),
  strength("machine-chest-press", "Machine Chest Press", "chest", ["machine"]),
  strength("machine-pec-fly", "Machine Pec Fly", "chest", ["machine"]),
  strength("dumbbell-fly", "Dumbbell Fly", "chest", ["dumbbell"]),
  strength("dumbbell-pullover", "Dumbbell Pullover", "chest", ["dumbbell"]),
  strength("deadlift", "Deadlift", "back", ["barbell", "dumbbell", "machine"]),
  strength("lat-pulldown", "Lat Pulldown", "back", ["cable", "machine"], { aliases: [oneArm("Single Arm Lat Pulldown", "cable")] }),
  strength("barbell-row", "Bent-Over Row", "back", ["barbell", "dumbbell", "machine"], {
    aliases: [
      named("Barbell Row", "barbell"),
      named("Dumbbell Bent-Over Row", "dumbbell"),
      named("Dumbbell Row", "dumbbell"),
      oneArm("Single Arm Dumbbell Row", "dumbbell"),
    ],
  }),
  strength("seated-cable-row", "Seated Cable Row", "back", ["cable", "machine"], { aliases: [oneArm("Single Arm Cable Row", "cable")] }),
  strength("pull-ups", "Pull-Ups", "back", ["bodyweight", "machine"]),
  strength("t-bar-row", "T-Bar Row", "back", ["barbell", "machine"]),
  strength("straight-arm-pulldown", "Straight Arm Pulldown", "back", ["cable"]),
  strength("back-extension", "Back Extension", "back", ["bodyweight", "machine"]),
  strength("barbell-squat", "Barbell Squat", "legs", ["barbell", "machine"]),
  strength("leg-press", "Leg Press", "legs", ["machine"]),
  strength("romanian-deadlift", "Romanian Deadlift", "legs", ["barbell", "dumbbell"], { ask: true }),
  strength("leg-extension", "Leg Extension", "legs", ["machine"]),
  strength("hamstring-curl", "Hamstring Curl", "legs", ["machine", "cable"]),
  strength("calf-raises", "Calf Raises", "legs", ["machine", "dumbbell", "barbell", "bodyweight"], { ask: true }),
  strength("overhead-press", "Overhead Press", "shoulders", ["barbell", "dumbbell", "machine"]),
  strength("lateral-raises", "Lateral Raises", "shoulders", ["dumbbell", "cable", "machine"], { ask: true, aliases: [oneArm("Single Arm Lateral Raise", "dumbbell")] }),
  strength("face-pulls", "Face Pulls", "shoulders", ["cable"]),
  strength("rear-delt-flyes", "Rear Delt Flyes", "shoulders", ["dumbbell", "cable", "machine"], { ask: true }),
  strength("front-raises", "Front Raises", "shoulders", ["dumbbell", "cable", "barbell"], { ask: true }),
  strength("seated-dumbbell-shoulder-press", "Seated Dumbbell Shoulder Press", "shoulders", ["dumbbell"]),
  strength("arnold-press", "Arnold Press", "shoulders", ["dumbbell"]),
  strength("upright-rows", "Upright Rows", "shoulders", ["barbell", "dumbbell", "cable"], { ask: true }),
  strength("bicep-curl", "Bicep Curl", "arms", ["dumbbell", "barbell", "cable", "machine"], {
    ask: true,
    aliases: [
      named("Barbell Curl", "barbell"),
      named("EZ-Bar Curl", "barbell"),
      named("Dumbbell Bicep Curl", "dumbbell"),
      named("Dumbbell Curl", "dumbbell"),
      named("Cable Curl", "cable"),
      named("Biceps Curl"),
      oneArm("Single Arm Bicep Curl", "dumbbell"),
      oneArm("Single Arm Dumbbell Curl", "dumbbell"),
      oneArm("Single Arm Cable Curl", "cable"),
    ],
  }),
  strength("hammer-curl", "Hammer Curl", "arms", ["dumbbell", "cable"], { ask: true }),
  strength("tricep-pushdown", "Tricep Pushdown", "arms", ["cable", "machine"], {
    aliases: [oneArm("Single-Arm Cable Pushdown", "cable"), oneArm("Single Arm Tricep Pushdown", "cable")],
  }),
  strength("skullcrushers", "Skullcrushers", "arms", ["barbell", "dumbbell", "cable"], { ask: true }),
  strength("wrist-curl", "Wrist Curl", "arms", ["dumbbell", "barbell", "cable"], { ask: true }),
  strength("reverse-wrist-curl", "Reverse Wrist Curl", "arms", ["dumbbell", "barbell", "cable"], { ask: true }),
  strength("incline-dumbbell-curl", "Incline Dumbbell Curl", "arms", ["dumbbell"]),
  strength("overhead-cable-extension", "Overhead Cable Extension", "arms", ["cable"]),
  strength("hanging-leg-raises", "Hanging Leg Raises", "core", ["bodyweight"]),
  strength("cable-crunch", "Cable Crunch", "core", ["cable", "machine"]),
  strength("sit-ups", "Sit-Ups", "core", ["bodyweight"]),
  strength("russian-twists", "Russian Twists", "core", ["bodyweight", "dumbbell", "cable"]),
  strength("bicycle-crunches", "Bicycle Crunches", "core", ["bodyweight"]),
  strength("palloff-press", "Pallof Press", "core", ["cable"]), // id keeps the old spelling: ids never change
  strength("bird-dog", "Bird Dog", "core", ["bodyweight"]),
  strength("dead-bug", "Dead Bug", "core", ["bodyweight"]),
  strength("v-up", "V-Up", "core", ["bodyweight"]),
  { id: "gx-incline-treadmill-walk", name: "Incline Treadmill Walk", group: "cardio", kind: "cardio", rateMinutes: 20, rateCalories: 140, treadmill: true },
  { id: "gx-stairmaster", name: "Stairmaster", group: "cardio", kind: "cardio", rateMinutes: 20, rateCalories: 180 },
  // Flat walking at about 5 km/h for a 75 kg member (ACSM, gross); with a distance the pace decides instead.
  { id: "gx-outdoor-walk", name: "Outdoor Walk", group: "cardio", kind: "cardio", rateMinutes: 20, rateCalories: 90, distance: true },
];

/** Feature 029: built-ins folded into another exercise. Their ids are never reused. */
export const MERGED_EXERCISES: Readonly<Record<string, { into: string; name: string } & Preset>> = {
  "gx-barbell-curl": { into: "gx-bicep-curl", name: "Barbell Curl", equipment: "barbell" },
  "gx-ez-bar-curl": { into: "gx-bicep-curl", name: "EZ-Bar Curl", equipment: "barbell" },
  "gx-single-arm-cable-pushdown": { into: "gx-tricep-pushdown", name: "Single-Arm Cable Pushdown", equipment: "cable", oneArm: true },
  "gx-single-arm-dumbbell-row": { into: "gx-barbell-row", name: "Single Arm Dumbbell Row", equipment: "dumbbell", oneArm: true },
  "gx-dumbbell-bent-over-row": { into: "gx-barbell-row", name: "Dumbbell Bent-Over Row", equipment: "dumbbell" },
  "gx-flat-dumbbell-press": { into: "gx-bench-press", name: "Flat Dumbbell Press", equipment: "dumbbell" },
};

/**
 * Built-ins taken off the Gym tab (never logged as of 2026-12-10). They stay in GYM_EXERCISES so their ids and
 * names stay reserved, boards keep their lift names, and old data still resolves; `buildLibrary` leaves them out.
 */
export const HIDDEN_BUILTINS: ReadonlySet<string> = new Set([
  "gx-arnold-press",
  "gx-bird-dog",
  "gx-cable-crunch",
  "gx-chest-dips",
  "gx-dead-bug",
  "gx-deadlift",
  "gx-dumbbell-fly",
  "gx-dumbbell-pullover",
  "gx-incline-dumbbell-curl",
  "gx-pull-ups",
  "gx-reverse-wrist-curl",
  "gx-romanian-deadlift",
  "gx-russian-twists",
  "gx-sit-ups",
  "gx-stairmaster",
  "gx-upright-rows",
  "gx-v-up",
]);

/** Built-ins shown on the Gym tab. */
export const VISIBLE_BUILTINS: readonly GymExerciseDef[] = GYM_EXERCISES.filter((e) => !HIDDEN_BUILTINS.has(e.id));

/** A library exercise's name or one of its old names, as comparison keys. */
export const namesOf = (e: { name: string; aliases?: readonly Alias[] }) => [e.name, ...(e.aliases ?? []).map((a) => a.name)].map(exerciseNameKey);

/** Built-ins plus active admin-added exercises (feature 015). Always pass it explicitly; only boards use built-ins alone. */
export type GymLibrary = readonly GymExerciseDef[];

export const findGymExercise = (id: string, library: GymLibrary) => library.find((e) => e.id === id);

/** Gym exercise ids never collide with workout ids (`std-`, `c-`), research R2. */
export const isGymId = (id: string) => id.startsWith("gx-") || id.startsWith("gc-");

// ---------------------------------------------------------------- totals

export interface GymSet {
  setNumber: number;
  reps: number;
  weightKg: number;
  completed: boolean;
  /** Feature 029. Absent = an old set nobody has classified. */
  equipment?: SetEquipment | null;
  oneArm?: boolean;
  /** Feature 023: when the set was first ticked (server-set, kept while ticked). Absent on older sets. */
  doneAt?: string;
}

/**
 * Feature 023 (research R2): the server stamps when a set is newly ticked. Matched by index: still ticked keeps its
 * time, newly ticked gets `nowIso`, unticked loses it. Edits therefore never restart "training now".
 */
export function stampDoneAt<S extends { completed: boolean; doneAt?: string }>(
  prev: readonly { completed: boolean; doneAt?: string }[],
  next: readonly S[],
  nowIso: string,
): (Omit<S, "doneAt"> & { doneAt?: string })[] {
  return next.map((s, i) => {
    const { doneAt: _d, ...rest } = s;
    if (!s.completed) return rest;
    const before = prev[i];
    if (before?.completed) return before.doneAt ? { ...rest, doneAt: before.doneAt } : rest;
    return { ...rest, doneAt: nowIso };
  });
}

export interface GymTotals {
  volumeKg: number;
  minutes: number;
  calories: number;
}

/**
 * Treadmill burn from the ACSM metabolic equations (gross, so comparable with the other estimates):
 * walking VO2 = 3.5 + 0.1·v + 1.8·v·grade, running (≥ 8 km/h) VO2 = 3.5 + 0.2·v + 0.9·v·grade (ml/kg/min, v in m/min);
 * kcal/min = VO2 · kg / 1000 · 5. Used when both incline and speed are logged; otherwise the minutes × rate rule.
 */
export const TREADMILL_RUNNING_KMH = 8;
export function treadmillCalories(input: { minutes: number; inclinePct: number; speedKmh: number; bodyWeightKg: number }): number {
  const v = (input.speedKmh * 1000) / 60;
  const grade = input.inclinePct / 100;
  const running = input.speedKmh >= TREADMILL_RUNNING_KMH;
  const vo2 = 3.5 + (running ? 0.2 : 0.1) * v + (running ? 0.9 : 1.8) * v * grade;
  return Math.round(((vo2 * input.bodyWeightKg) / 1000) * 5 * input.minutes);
}

/** Average pace of a distance cardio entry, km/h (one decimal is enough for display). */
export const paceKmh = (distanceKm: number, minutes: number) => (distanceKm * 60) / minutes;

/**
 * Cardio entry totals: the treadmill equation when incline and speed are both logged; for an outdoor entry with a
 * distance, the same equation on level ground at its average pace (elevation gain is not net climb, so it is
 * ignored); else feature 002's rate rule.
 */
export function cardioEntryTotals(input: {
  rateMinutes: number;
  rateCalories: number;
  minutes: number;
  treadmill?: { inclinePct?: number | null | undefined; speedKmh?: number | null | undefined; bodyWeightKg: number } | null;
  outdoor?: { distanceKm?: number | null | undefined; bodyWeightKg: number } | null;
}): { minutes: number; calories: number } {
  const t = input.treadmill;
  if (t && t.inclinePct != null && t.speedKmh != null) {
    return { minutes: input.minutes, calories: treadmillCalories({ minutes: input.minutes, inclinePct: t.inclinePct, speedKmh: t.speedKmh, bodyWeightKg: t.bodyWeightKg }) };
  }
  const o = input.outdoor;
  if (o && o.distanceKm != null && o.distanceKm > 0) {
    const speedKmh = paceKmh(o.distanceKm, input.minutes);
    return { minutes: input.minutes, calories: treadmillCalories({ minutes: input.minutes, inclinePct: 0, speedKmh, bodyWeightKg: o.bodyWeightKg }) };
  }
  return cardioTotals(input.rateMinutes, input.rateCalories, input.minutes);
}

/**
 * FR-013, ticked sets only: an unticked set is a draft and counts toward nothing (feature 025, which replaced 006's
 * "every set counts" for minutes and calories; volume has been ticked-only since 023). Volume is summed in tenths of a
 * kg to avoid float drift.
 */
export function gymTotals(sets: readonly { reps: number; weightKg: number; completed: boolean; equipment?: SetEquipment | null; oneArm?: boolean }[]): GymTotals {
  let tenths = 0;
  let ticked = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    ticked++;
    tenths += setVolumeTenths(s);
  }
  return {
    volumeKg: tenths / 10,
    minutes: Math.round(ticked * MINUTES_PER_SET),
    calories: ticked * KCAL_PER_SET,
  };
}

/** FR-016: cardio follows feature 002's rate rule. */
export function cardioTotals(rateMinutes: number, rateCalories: number, minutes: number) {
  return { minutes, calories: caloriesFor(rateMinutes, rateCalories, minutes) };
}

/** Heaviest set; ties → more reps → lower set number (research R6). */
export function topSet<T extends { setNumber: number; weightKg: number; reps: number; equipment?: SetEquipment | null; oneArm?: boolean }>(
  sets: readonly T[],
): { weightKg: number; reps: number; setNumber: number; equipment?: SetEquipment; oneArm?: boolean } | null {
  let best: T | null = null;
  for (const s of sets) {
    if (
      !best ||
      s.weightKg > best.weightKg ||
      (s.weightKg === best.weightKg && s.reps > best.reps) ||
      (s.weightKg === best.weightKg && s.reps === best.reps && s.setNumber < best.setNumber)
    ) {
      best = s;
    }
  }
  return best
    ? { weightKg: best.weightKg, reps: best.reps, setNumber: best.setNumber, ...(best.equipment ? { equipment: best.equipment } : {}), ...(best.oneArm ? { oneArm: true } : {}) }
    : null;
}

export const formatWeight = (kg: number) => (kg === 0 ? "BW" : `${kg}`);

export function formatLast(top: { weightKg: number; reps: number; equipment?: SetEquipment | null; oneArm?: boolean }): string {
  return `Last: ${formatSetShort(top)}`;
}

// ---------------------------------------------------------------- typed input

export type ParseResult = { ok: true; value: number } | { ok: false; message: string };

const NUMBER_RE = /^\d*(?:\.\d+)?$/;

function toNumber(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  if (!s || !NUMBER_RE.test(s) || s === ".") return null;
  return Number(s);
}

export const WEIGHT_MESSAGE = "Weight must be 0–500 kg in 0.5 kg steps";
export const REPS_MESSAGE = "Reps must be a whole number from 1 to 100";
export const GYM_MINUTES_MESSAGE = "Minutes must be a whole number from 1 to 600";

export function parseWeight(raw: string): ParseResult {
  const n = toNumber(raw);
  if (n === null || n > GYM_MAX_WEIGHT || !Number.isInteger(n * 2)) return { ok: false, message: WEIGHT_MESSAGE };
  return { ok: true, value: n };
}

const wholeIn = (min: number, max: number, message: string) => (raw: string): ParseResult => {
  const n = toNumber(raw);
  if (n === null || !Number.isInteger(n) || n < min || n > max) return { ok: false, message };
  return { ok: true, value: n };
};

export const parseReps = wholeIn(1, GYM_MAX_REPS, REPS_MESSAGE);

// Treadmill details (optional, Incline Treadmill Walk only). Informational: calories still follow the minutes.
export const GYM_MAX_INCLINE = 15;
export const GYM_INCLINE_STEP = 0.5;
export const GYM_MIN_SPEED = 0.5;
export const GYM_MAX_SPEED = 25;
export const GYM_SPEED_STEP = 0.5;
export const GYM_DEFAULT_INCLINE = 10;
export const GYM_DEFAULT_SPEED = 5;
export const INCLINE_MESSAGE = `Incline must be 0–${GYM_MAX_INCLINE}% in 0.5% steps`;
export const SPEED_MESSAGE = `Speed must be ${GYM_MIN_SPEED}–${GYM_MAX_SPEED} km/h with at most one decimal`;

export function parseIncline(raw: string): ParseResult {
  const n = toNumber(raw);
  if (n === null || n > GYM_MAX_INCLINE || !Number.isInteger(n * 2)) return { ok: false, message: INCLINE_MESSAGE };
  return { ok: true, value: n };
}

export function parseSpeed(raw: string): ParseResult {
  const n = toNumber(raw);
  if (n === null || n < GYM_MIN_SPEED || n > GYM_MAX_SPEED || Math.abs(n * 10 - Math.round(n * 10)) > 1e-9) return { ok: false, message: SPEED_MESSAGE };
  return { ok: true, value: Math.round(n * 10) / 10 };
}
export const parseMinutes = wholeIn(1, 600, GYM_MINUTES_MESSAGE);

// Outdoor distance (optional, Outdoor Walk only). With it, calories follow the average pace.
export const GYM_MIN_DISTANCE = 0.01;
export const GYM_MAX_DISTANCE = 150;
export const GYM_DISTANCE_STEP = 0.5;
export const GYM_DEFAULT_DISTANCE = 3;
export const DISTANCE_MESSAGE = `Distance must be ${GYM_MIN_DISTANCE}–${GYM_MAX_DISTANCE} km with at most two decimals`;
export const PACE_MESSAGE = `That's faster than ${GYM_MAX_SPEED} km/h: check the distance and minutes`;
/** The distance and minutes give a pace nobody walks or runs. */
export const paceTooFast = (distanceKm: number, minutes: number) => paceKmh(distanceKm, minutes) > GYM_MAX_SPEED;

export function parseDistance(raw: string): ParseResult {
  const n = toNumber(raw);
  if (n === null || n < GYM_MIN_DISTANCE || n > GYM_MAX_DISTANCE || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { ok: false, message: DISTANCE_MESSAGE };
  return { ok: true, value: Math.round(n * 100) / 100 };
}

// ---------------------------------------------------------------- own exercises

export const ExerciseNameSchema = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Name is required").max(40, "Name must be at most 40 characters"));

/** True if `name` clashes with a library exercise or one of `existingNames`, ignoring case and spacing (FR-005). */
export function isExerciseNameTaken(name: string, existingNames: readonly string[], library: GymLibrary): boolean {
  const n = exerciseNameKey(name);
  return (
    library.some((e) => namesOf(e).includes(n)) ||
    existingNames.some((e) => exerciseNameKey(e) === n)
  );
}

// ---------------------------------------------------------------- admin catalog (feature 015)

export const CATALOG_LIMIT = 200;
export const CATALOG_GROUPS = ["chest", "back", "legs", "shoulders", "arms", "core"] as const;
export const CatalogGroupSchema = z.enum(CATALOG_GROUPS);
export type CatalogGroup = z.infer<typeof CatalogGroupSchema>;

export const CatalogExerciseSchema = z
  .object({
    exerciseId: z.string().regex(/^gx-[a-z0-9-]+$/),
    name: ExerciseNameSchema,
    group: CatalogGroupSchema,
    kind: z.literal("strength"),
    status: z.enum(["active", "retired"]),
    createdAt: z.string(),
    createdBy: z.string(),
    updatedAt: z.string(),
    updatedBy: z.string(),
  })
  .strict();
export type CatalogExercise = z.infer<typeof CatalogExerciseSchema>;

/** Feature 029: an admin catalog row that a built-in (or a merged id) already covers. */
export const isShadowed = (c: { exerciseId: string; name: string }) =>
  c.exerciseId in MERGED_EXERCISES || GYM_EXERCISES.some((e) => e.id === c.exerciseId || namesOf(e).includes(exerciseNameKey(c.name)));

/** Built-ins first (code order), then active catalog exercises A→Z; retired ones are hidden, never deleted. */
export function buildLibrary(catalog: readonly CatalogExercise[]): GymLibrary {
  const extra = catalog
    // Feature 029: a row a built-in now covers (same id, name or old name) is hidden.
    .filter((c) => c.status === "active" && !isShadowed(c))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((c): GymExerciseDef => ({ id: c.exerciseId, name: c.name, group: c.group, kind: "strength", source: "catalog", equipment: openEquipment(c.name) }));
  return [...VISIBLE_BUILTINS, ...extra];
}

/** Permanent id for a new catalog exercise: `gx-<slug>`, then `-2`, `-3`… while taken (built-in ids always are). */
export function catalogId(name: string, takenIds: readonly string[]): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "exercise";
  const taken = new Set([...GYM_EXERCISES.map((e) => e.id), ...Object.keys(MERGED_EXERCISES), ...takenIds]);
  const base = `gx-${slug}`;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Admin create/rename: a name is taken by any built-in or any catalog row, retired ones included. */
export function isLibraryNameTaken(name: string, catalogAll: readonly { name: string }[]): boolean {
  const n = exerciseNameKey(name);
  return GYM_EXERCISES.some((e) => namesOf(e).includes(n)) || catalogAll.some((c) => exerciseNameKey(c.name) === n);
}

// ---------------------------------------------------------------- views

export interface GymEntryView {
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  exerciseKind: ExerciseKind;
  sets: GymSet[] | null;
  volumeKg: number | null;
  minutes: number;
  calories: number;
  /** Feature 007: the AI's one-line reason when it adjusted calories; null otherwise. */
  aiNote: string | null;
  /** Feature 010: an unusual jump awaiting "Looks right"; set by the server from the member's squad stats. */
  jumpFlag: boolean;
  /** Treadmill details, null when not logged. */
  inclinePct: number | null;
  speedKmh: number | null;
  /** Outdoor distance (km), null when not logged. */
  distanceKm: number | null;
  updatedAt: string;
}

export interface GymLast {
  date: string;
  sets: GymSet[] | null;
  minutes: number;
  inclinePct: number | null;
  speedKmh: number | null;
  distanceKm: number | null;
  top: { weightKg: number; reps: number; equipment?: SetEquipment; oneArm?: boolean } | null;
}

export interface GymExerciseView {
  exerciseId: string;
  name: string;
  group: MuscleGroup;
  kind: ExerciseKind;
  isBuiltIn: boolean;
  /** Logs incline and speed too (Incline Treadmill Walk). */
  treadmill: boolean;
  /** Logs distance too (Outdoor Walk). */
  distance: boolean;
  /** Cardio rate (built-in cardio only). */
  rateMinutes: number | null;
  rateCalories: number | null;
  entry: GymEntryView | null;
  last: GymLast | null;
  /** Feature 019, per equipment/arm variant since 029: own bests before the viewed day. null/absent = unknown (no badge). */
  bests?: Record<string, PrBests | null> | null;
  /** Feature 029: chips offered (empty for cardio), the default and old names. */
  equipmentOptions?: Equipment[];
  defaultEquipment?: Equipment | null;
  defaultOneArm?: boolean;
  aliases?: Alias[];
  /** The latest old set that needs the one-time "Was that…" answer; null when there is nothing to ask. */
  pastQuestion?: { date: string; weightKg: number; reps: number } | null;
}

export interface GymView {
  /** The member's own effective body weight (treadmill calorie preview). */
  bodyWeightKg: number;
  date: string;
  today: string;
  timezone: string;
  editable: boolean;
  exercises: GymExerciseView[];
  summary: Summary;
  /** Feature 025: draft sets on earlier editable days, newest first (today's view only). */
  earlierDrafts: { date: string; sets: number }[];
}

export interface OwnExercise {
  exerciseId: string;
  name: string;
  group: MuscleGroup;
  /** Feature 029: the member's default chip and arm setting. */
  equipment?: Equipment;
  oneArm?: boolean;
}

/** The chip fields of a view row (none for cardio). */
export function equipmentView(info: ExerciseEquipment | null, defaultOneArm = false, aliases: readonly Alias[] = []) {
  return {
    equipmentOptions: info ? [...info.options] : [],
    defaultEquipment: info?.default ?? null,
    defaultOneArm,
    aliases: [...aliases],
  };
}

export const isGymEntry = (e: StoredEntry) => e.kind === "gym";

export function toGymEntryView(e: StoredEntry): GymEntryView {
  const kind = e.exerciseKind ?? "strength";
  return {
    exerciseId: e.workoutId,
    name: e.name,
    muscleGroup: e.muscleGroup ?? "chest",
    exerciseKind: kind,
    sets: kind === "strength" ? (e.sets ?? []) : null,
    volumeKg: kind === "strength" ? (e.volumeKg ?? 0) : null,
    minutes: e.minutes,
    calories: e.calories,
    aiNote: e.aiNote ?? null,
    jumpFlag: false,
    inclinePct: e.inclinePct ?? null,
    speedKmh: e.speedKmh ?? null,
    distanceKm: e.distanceKm ?? null,
    updatedAt: e.updatedAt ?? "",
  };
}

export function toGymLast(e: StoredEntry & { date: string }): GymLast {
  const v = toGymEntryView(e);
  const top = v.sets ? topSet(v.sets) : null;
  const { setNumber: _n, ...best } = top ?? { setNumber: 0, weightKg: 0, reps: 0 };
  return { date: e.date, sets: v.sets, minutes: v.minutes, inclinePct: v.inclinePct, speedKmh: v.speedKmh, distanceKm: v.distanceKm, top: top ? best : null };
}

/** Latest gym entries kept per exercise in the member's "last time" index. */
export const GYM_LAST_KEEP = 3;
/** exerciseId → that exercise's latest entries, newest first (at most GYM_LAST_KEEP). */
export type GymLastIndex = Record<string, GymLast[]>;

/** Built from all of a member's entries on every workout write, so the Gym tab needs one read instead of one per exercise. */
export function buildGymLastIndex(entries: readonly (StoredEntry & { date: string })[]): GymLastIndex {
  const out: GymLastIndex = {};
  const sorted = entries.filter(isGymEntry).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  for (const e of sorted) {
    const list = (out[e.workoutId] ??= []);
    if (list.length < GYM_LAST_KEEP) list.push(toGymLast(e));
  }
  return out;
}

/**
 * The latest entry before `date` from the index: `null` when there is none, `undefined` when the index can't tell
 * (every kept entry is on or after `date` and older ones may exist), so the caller queries.
 */
export function pickGymLast(index: GymLastIndex, exerciseId: string, date: string): GymLast | null | undefined {
  const list = index[exerciseId] ?? [];
  const hit = list.find((l) => l.date < date);
  if (hit) return hit;
  return list.length < GYM_LAST_KEEP ? null : undefined;
}

export function buildGymView(input: {
  date: string;
  today: string;
  timezone: string;
  ownExercises: readonly OwnExercise[];
  library: GymLibrary;
  /** All of the day's entries (workouts and gym). */
  entries: readonly StoredEntry[];
  last: Readonly<Record<string, GymLast | null>>;
  bodyWeightKg?: number;
}): GymView {
  const byId = new Map(input.entries.filter(isGymEntry).map((e) => [e.workoutId, e]));
  const view = (
    def: Omit<GymExerciseView, "entry" | "last">,
  ): GymExerciseView => {
    const e = byId.get(def.exerciseId);
    return { ...def, entry: e ? toGymEntryView(e) : null, last: input.last[def.exerciseId] ?? null };
  };
  const exercises: GymExerciseView[] = input.library.map((d) =>
    view({
      exerciseId: d.id,
      name: d.name,
      group: d.group,
      kind: d.kind,
      isBuiltIn: true,
      treadmill: d.treadmill === true,
      distance: d.distance === true,
      rateMinutes: d.rateMinutes ?? null,
      rateCalories: d.rateCalories ?? null,
      ...equipmentView(d.equipment ?? null, false, d.aliases),
    }),
  );
  const own = [...input.ownExercises].sort((a, b) => a.name.localeCompare(b.name, "en"));
  for (const o of own) {
    exercises.push(
      view({
        exerciseId: o.exerciseId,
        name: o.name,
        group: o.group,
        kind: "strength",
        isBuiltIn: false,
        treadmill: false,
        distance: false,
        rateMinutes: null,
        rateCalories: null,
        ...equipmentView(openEquipment(o.name, o.equipment), o.oneArm === true),
      }),
    );
  }
  const shown = new Set(exercises.map((e) => e.exerciseId));
  for (const e of byId.values()) {
    if (shown.has(e.workoutId)) continue;
    const v = toGymEntryView(e);
    exercises.push({
      exerciseId: v.exerciseId,
      name: v.name,
      group: v.muscleGroup,
      kind: v.exerciseKind,
      isBuiltIn: false,
      treadmill: false,
      distance: false,
      rateMinutes: e.rateMinutes,
      rateCalories: e.rateCalories,
      ...equipmentView(v.exerciseKind === "strength" ? openEquipment(v.name) : null),
      entry: v,
      last: input.last[v.exerciseId] ?? null,
    });
  }
  return {
    bodyWeightKg: input.bodyWeightKg ?? DEFAULT_BODY_WEIGHT_KG,
    date: input.date,
    today: input.today,
    timezone: input.timezone,
    editable: isEditableDay(input.date, input.today),
    exercises,
    summary: summarize(input.entries),
    earlierDrafts: [],
  };
}

/** A non-empty query searches every group by name (ignoring case and spacing); otherwise filter by group (FR-003, FR-004). */
export function filterExercises<T extends { name: string; group: MuscleGroup; aliases?: readonly Alias[] }>(list: readonly T[], group: MuscleGroup, query: string): T[] {
  const q = exerciseNameKey(query);
  if (q) return list.filter((e) => namesOf(e).some((n) => n.includes(q)));
  return list.filter((e) => e.group === group);
}

/** FR-016: the equipment and arm setting implied by the old name the query found the exercise under. */
export function searchPreset(exercise: { name: string; aliases?: readonly Alias[] }, query: string): Preset | null {
  const q = exerciseNameKey(query);
  if (!q || exerciseNameKey(exercise.name).includes(q)) return null;
  const alias = exercise.aliases?.find((a) => exerciseNameKey(a.name).includes(q));
  return alias ? presetOf(alias) : null;
}

/**
 * The exercise a given id or name means for the AI's logging: library or own by id or name, a merged id, or an old
 * name, with the equipment and arm setting the old one implied.
 */
export function resolveGymExercise(
  idOrName: string,
  own: readonly { exerciseId: string; name: string; removedAt?: string }[],
  library: GymLibrary,
): ({ exerciseId: string } & Preset) | null {
  if (findGymExercise(idOrName, library) || own.some((e) => e.exerciseId === idOrName && !e.removedAt)) return { exerciseId: idOrName };
  const merged = MERGED_EXERCISES[idOrName];
  if (merged) return { exerciseId: merged.into, ...presetOf(merged) };
  const exact = findGymExerciseByName(idOrName, own, library);
  if (exact) return { exerciseId: exact };
  const n = exerciseNameKey(idOrName);
  const hit = matchDuplicate(idOrName, library.filter((e) => namesOf(e).includes(n)));
  return hit;
}

/** Total lifted volume (kg) of a day's gym entries; cardio and activity entries add nothing (feature 007, R7). */
export function dayGymVolume(entries: readonly StoredEntry[]): number {
  return entries.reduce((sum, e) => sum + (e.kind === "gym" && typeof e.volumeKg === "number" ? e.volumeKg : 0), 0);
}

/**
 * Exercise id for an exact name (case and spacing ignored) among the library and the member's active own
 * exercises, or null. Used by the AI's upsert_workout_log (feature 007, R12): no fuzzy matching, so a typo never
 * logs the wrong lift.
 */
export function findGymExerciseByName(
  name: string,
  own: readonly { exerciseId: string; name: string; removedAt?: string }[],
  library: GymLibrary,
): string | null {
  const n = exerciseNameKey(name);
  const builtIn = library.find((e) => exerciseNameKey(e.name) === n);
  if (builtIn) return builtIn.id;
  return own.find((e) => !e.removedAt && exerciseNameKey(e.name) === n)?.exerciseId ?? null;
}
