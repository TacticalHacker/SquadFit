import {
  GYM_CARDIO_STEP,
  GYM_DEFAULT_DISTANCE,
  GYM_DISTANCE_STEP,
  GYM_MAX_DISTANCE,
  GYM_MIN_DISTANCE,
  GYM_DEFAULT_INCLINE,
  GYM_DEFAULT_SPEED,
  GYM_INCLINE_STEP,
  GYM_MAX_INCLINE,
  GYM_MAX_SPEED,
  GYM_MIN_SPEED,
  GYM_SPEED_STEP,
  GYM_DEFAULT_CARDIO_MINUTES,
  GYM_DEFAULT_REPS,
  GYM_DEFAULT_SETS,
  GYM_MAX_REPS,
  GYM_MAX_SETS,
  GYM_MAX_WEIGHT,
  cardioEntryTotals,
  gymTotals,
  parseDistance,
  parseIncline,
  parseMinutes,
  parseReps,
  parseSpeed,
  parseWeight,
  stepWeight,
  type ExerciseKind,
  type GymSet,
  type ParseResult,
} from "./gym";
import { DEFAULT_BODY_WEIGHT_KG } from "./profile";
import { supportsOneArm, type Equipment, type Preset, type SetEquipment } from "./equipment";
import type { GymSaveResult } from "../contracts/gym";

/**
 * Pure state machine behind the gym drawer (research R7). Shared so the steppers are unit-tested
 * without a DOM, and so the footer preview uses the same math as the server (FR-013, FR-014).
 */

export interface DrawerRow {
  weightKg: number;
  reps: number;
  completed: boolean;
  /** True once the member changed this row's reps by hand (FR-010). */
  repsEdited: boolean;
  /**
   * Feature 025: false = filled in by the app (last session, defaults, Repeat) and never saved unless ticked or edited.
   * Rows from a saved entry, rows the member added and rows in drafts saved before this flag existed are the member's own.
   */
  touched?: boolean;
  /** Feature 029. null = an old set nobody has classified (kept that way until ticked or the chip changes). */
  equipment?: SetEquipment | null;
  oneArm?: boolean;
}

export interface DrawerState {
  mode: ExerciseKind;
  defaultReps: number;
  rows: DrawerRow[];
  minutes: number;
  /** Treadmill details; null = not logged. Optional so drafts saved before them still load. */
  inclinePct?: number | null;
  speedKmh?: number | null;
  /** Outdoor distance (km); null = not logged. Optional so older drafts still load. */
  distanceKm?: number | null;
  /** Feature 029: the selected chip and arm setting (strength). Applies to sets not yet ticked. */
  equipment?: Equipment;
  oneArm?: boolean;
  /** True once anything changed since the drawer opened. */
  dirty: boolean;
}

export type DrawerAction =
  | { type: "addSet" }
  | { type: "removeSet" }
  | { type: "defaultReps"; delta: number }
  | { type: "setDefaultReps"; value: number }
  | { type: "weight"; index: number; delta: number }
  | { type: "setWeight"; index: number; value: number }
  | { type: "reps"; index: number; delta: number }
  | { type: "setReps"; index: number; value: number }
  | { type: "toggleDone"; index: number }
  | { type: "minutes"; delta: number }
  | { type: "setMinutes"; value: number }
  | { type: "incline"; delta: number }
  | { type: "setIncline"; value: number | null }
  | { type: "speed"; delta: number }
  | { type: "setSpeed"; value: number | null }
  | { type: "distance"; delta: number }
  | { type: "setDistance"; value: number | null }
  | { type: "equipment"; value: Equipment }
  | { type: "oneArm"; value: boolean };

export interface DrawerExercise {
  kind: ExerciseKind;
  rateMinutes?: number | null;
  rateCalories?: number | null;
  /** Incline Treadmill Walk: calories follow incline, speed and the member's body weight once both are set. */
  treadmill?: boolean;
  /** Outdoor Walk: calories follow the pace (distance ÷ minutes) and the member's body weight once a distance is set. */
  distance?: boolean;
  bodyWeightKg?: number;
  equipmentOptions?: readonly Equipment[];
  defaultEquipment?: Equipment | null;
  defaultOneArm?: boolean;
}

type Chip = { equipment?: Equipment | undefined; oneArm?: boolean | undefined };

/** FR-002: the search's preset, else the member's latest classified set of this exercise, else the default. */
function chipFor(exercise: DrawerExercise, sources: readonly (Source | null | undefined)[], preset?: Preset | null): Chip {
  const options = exercise.equipmentOptions ?? [];
  const offered = (e: unknown): e is Equipment => options.includes(e as Equipment);
  const fallback = exercise.defaultEquipment ?? options[0];
  if (!fallback) return {};
  const used = sources.map((s) => [...(s?.sets ?? [])].reverse().find((r) => offered(r.equipment))).find(Boolean);
  const from = used ? { equipment: used.equipment as Equipment, oneArm: used.oneArm === true } : { equipment: fallback, oneArm: exercise.defaultOneArm === true };
  const equipment = offered(preset?.equipment) ? preset.equipment : from.equipment;
  const oneArm = preset ? preset.oneArm === true : from.oneArm;
  return { equipment, oneArm: oneArm && supportsOneArm(equipment) };
}

const stamp = (chip: Chip): Pick<DrawerRow, "equipment" | "oneArm"> =>
  chip.equipment ? { equipment: chip.equipment, ...(chip.oneArm ? { oneArm: true } : {}) } : {};

/** The chip as drawer state, without undefined fields. */
const chipState = (chip: Chip): { equipment?: Equipment; oneArm?: boolean } =>
  chip.equipment ? { equipment: chip.equipment, oneArm: chip.oneArm === true } : {};

/** Gives a row the selected chip, replacing whatever it had. */
function withChip(row: DrawerRow, chip: Chip): DrawerRow {
  const { equipment: _e, oneArm: _o, ...rest } = row;
  return { ...rest, ...stamp(chip) };
}

type Source = { sets?: readonly GymSet[] | null; minutes?: number; inclinePct?: number | null; speedKmh?: number | null; distanceKm?: number | null };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clampWeight = (n: number) => clamp(Math.round(n * 2) / 2, 0, GYM_MAX_WEIGHT);
const clampReps = (n: number) => clamp(Math.round(n), 1, GYM_MAX_REPS);
const clampMinutes = (n: number) => clamp(Math.round(n), 1, 600);
const clampIncline = (n: number) => clamp(Math.round(n * 2) / 2, 0, GYM_MAX_INCLINE);
const clampSpeed = (n: number) => clamp(Math.round(n * 10) / 10, GYM_MIN_SPEED, GYM_MAX_SPEED);
const clampDistance = (n: number) => clamp(Math.round(n * 100) / 100, GYM_MIN_DISTANCE, GYM_MAX_DISTANCE);

/** Starting state: draft → saved entry → last earlier entry → defaults (data-model "Drawer state"). */
export function initDrawer(input: { exercise: DrawerExercise; draft?: DrawerState | null; entry?: Source | null; last?: Source | null; preset?: Preset | null }): DrawerState {
  const chip = input.exercise.kind === "strength" ? chipFor(input.exercise, [input.draft && { sets: input.draft.rows as unknown as GymSet[] }, input.entry, input.last], input.preset) : {};
  if (input.draft) {
    if (input.draft.mode !== "strength" || !chip.equipment) return input.draft;
    // Drafts saved before 029 have no chip; a search preset re-aims the sets not yet ticked.
    const current = input.draft.equipment && !input.preset ? chipState({ equipment: input.draft.equipment, oneArm: input.draft.oneArm }) : chip;
    const rows = input.draft.rows.map((r) => (!r.completed && (input.preset || r.equipment === undefined) ? withChip(r, current) : r));
    return { ...input.draft, ...chipState(current), rows };
  }
  const from = input.entry ?? input.last ?? null;
  if (input.exercise.kind === "cardio") {
    return {
      mode: "cardio",
      defaultReps: GYM_DEFAULT_REPS,
      rows: [],
      minutes: from?.minutes ?? GYM_DEFAULT_CARDIO_MINUTES,
      // Prefilled from the saved entry or last time; nothing is logged until the member sets a value.
      inclinePct: from?.inclinePct ?? null,
      speedKmh: from?.speedKmh ?? null,
      distanceKm: from?.distanceKm ?? null,
      dirty: false,
    };
  }
  const keepTicks = Boolean(input.entry);
  const sets = from?.sets ?? [];
  if (sets.length === 0) {
    const rows = Array.from({ length: GYM_DEFAULT_SETS }, () => ({ weightKg: 0, reps: GYM_DEFAULT_REPS, completed: false, repsEdited: false, touched: false, ...stamp(chip) }));
    return { mode: "strength", defaultReps: GYM_DEFAULT_REPS, rows, minutes: 0, dirty: false, ...chipState(chip) };
  }
  const rows = sets.map((s) => {
    const row: DrawerRow = { weightKg: s.weightKg, reps: s.reps, completed: keepTicks && s.completed, repsEdited: false, touched: keepTicks };
    // A saved set keeps what it was; a prefill from last time takes the selected chip.
    if (keepTicks && !(input.preset && !row.completed)) return chip.equipment ? { ...row, equipment: s.equipment ?? null, ...(s.oneArm ? { oneArm: true } : {}) } : row;
    return withChip(row, chip);
  });
  // Saved set by set: last time's remaining sets come back as untouched prefills, so set 2 isn't typed from memory.
  if (keepTicks) {
    for (const s of input.last?.sets?.slice(rows.length) ?? []) {
      rows.push(withChip({ weightKg: s.weightKg, reps: s.reps, completed: false, repsEdited: false, touched: false }, chip));
    }
  }
  return { mode: "strength", defaultReps: rows[rows.length - 1]!.reps, rows, minutes: 0, dirty: false, ...chipState(chip) };
}

function updateRow(state: DrawerState, index: number, fn: (r: DrawerRow) => DrawerRow): DrawerRow[] {
  return state.rows.map((r, i) => (i === index ? fn(r) : r));
}

/**
 * Fill-down: a value set on one row also goes to the later rows the app filled in (untouched, not ticked) that had the
 * same value, so 60 kg typed on set 1 of a new exercise fills sets 2 and 3, while a pyramid from last time keeps its
 * other weights. Filled rows stay untouched: they still count only once ticked or edited.
 */
function fillDown(rows: DrawerRow[], index: number, before: DrawerRow, key: "weightKg" | "reps"): DrawerRow[] {
  const value = rows[index]![key];
  if (value === before[key]) return rows;
  return rows.map((r, i) => (i > index && !r.completed && r.touched === false && r[key] === before[key] ? { ...r, [key]: value } : r));
}

/** Sets one row and fills the change down. */
function editRow(state: DrawerState, index: number, key: "weightKg" | "reps", fn: (r: DrawerRow) => DrawerRow): DrawerState {
  const before = state.rows[index];
  if (!before) return state;
  return { ...state, rows: fillDown(updateRow(state, index, fn), index, before, key) };
}

function withDefaultReps(state: DrawerState, value: number): DrawerState {
  const defaultReps = clampReps(value);
  return { ...state, defaultReps, rows: state.rows.map((r) => (r.repsEdited ? r : { ...r, reps: defaultReps })) };
}

function reduce(state: DrawerState, action: DrawerAction): DrawerState {
  switch (action.type) {
    case "addSet": {
      if (state.rows.length >= GYM_MAX_SETS) return state;
      const last = state.rows[state.rows.length - 1];
      const chip = { equipment: state.equipment, oneArm: state.oneArm };
      const row = last
        ? withChip({ ...last, completed: false, touched: true }, chip)
        : { weightKg: 0, reps: state.defaultReps, completed: false, repsEdited: false, touched: true, ...stamp(chip) };
      return { ...state, rows: [...state.rows, row] };
    }
    // A ticked set is never removed this way: untick it first.
    case "removeSet":
      return state.rows.length <= 1 || state.rows[state.rows.length - 1]!.completed ? state : { ...state, rows: state.rows.slice(0, -1) };
    case "defaultReps":
      return withDefaultReps(state, state.defaultReps + action.delta);
    case "setDefaultReps":
      return withDefaultReps(state, action.value);
    case "weight":
      return editRow(state, action.index, "weightKg", (r) => ({ ...r, weightKg: clampWeight(stepWeight(r.weightKg, action.delta < 0 ? -1 : 1, r.equipment)), touched: true }));
    case "setWeight":
      return editRow(state, action.index, "weightKg", (r) => ({ ...r, weightKg: clampWeight(action.value), touched: true }));
    case "reps":
      return editRow(state, action.index, "reps", (r) => ({ ...r, reps: clampReps(r.reps + action.delta), repsEdited: true, touched: true }));
    case "setReps":
      return editRow(state, action.index, "reps", (r) => ({ ...r, reps: clampReps(action.value), repsEdited: true, touched: true }));
    case "toggleDone":
      return {
        ...state,
        rows: updateRow(state, action.index, (r) => {
          const next = { ...r, completed: !r.completed, touched: true };
          // Ticking an unclassified set records the selected chip.
          return next.completed && next.equipment === null ? withChip(next, { equipment: state.equipment, oneArm: state.oneArm }) : next;
        }),
      };
    case "equipment":
    case "oneArm": {
      const equipment = action.type === "equipment" ? action.value : state.equipment;
      if (!equipment) return state;
      const oneArm = (action.type === "oneArm" ? action.value : state.oneArm === true) && supportsOneArm(equipment);
      if (equipment === state.equipment && oneArm === (state.oneArm === true)) return state;
      return { ...state, equipment, oneArm, rows: state.rows.map((r) => (r.completed ? r : withChip(r, { equipment, oneArm }))) };
    }
    case "minutes":
      return { ...state, minutes: clampMinutes(state.minutes + action.delta * GYM_CARDIO_STEP) };
    case "setMinutes":
      return { ...state, minutes: clampMinutes(action.value) };
    // The first tap on an unset value starts at a sensible default instead of 0.
    case "incline":
      return { ...state, inclinePct: state.inclinePct == null ? GYM_DEFAULT_INCLINE : clampIncline(state.inclinePct + action.delta * GYM_INCLINE_STEP) };
    case "setIncline":
      return { ...state, inclinePct: action.value === null ? null : clampIncline(action.value) };
    case "speed":
      return { ...state, speedKmh: state.speedKmh == null ? GYM_DEFAULT_SPEED : clampSpeed(state.speedKmh + action.delta * GYM_SPEED_STEP) };
    case "setSpeed":
      return { ...state, speedKmh: action.value === null ? null : clampSpeed(action.value) };
    // Steps land on the 0.5 km grid; a typed 4.04 keeps its decimals until the next tap.
    case "distance": {
      const d = state.distanceKm;
      if (d == null) return { ...state, distanceKm: GYM_DEFAULT_DISTANCE };
      const grid = action.delta > 0 ? Math.floor(d / GYM_DISTANCE_STEP + 1e-9) + 1 : Math.ceil(d / GYM_DISTANCE_STEP - 1e-9) - 1;
      return { ...state, distanceKm: clampDistance(grid * GYM_DISTANCE_STEP) };
    }
    case "setDistance":
      return { ...state, distanceKm: action.value === null ? null : clampDistance(action.value) };
  }
}

export function drawerReducer(state: DrawerState, action: DrawerAction): DrawerState {
  const next = reduce(state, action);
  if (next === state) return state;
  return next.dirty ? next : { ...next, dirty: true };
}

// ---------------------------------------------------------------- unticked sets (feature 025)

export type UntickedChoice = "done" | "draft" | "discard";

const isOwn = (r: DrawerRow) => r.touched !== false;

/** Rows the member filled in or edited but did not tick: the "N sets not ticked" prompt. */
export function pendingCount(state: DrawerState): number {
  return state.mode === "strength" ? state.rows.filter((r) => !r.completed && isOwn(r)).length : 0;
}

/**
 * The rows to save after the leave prompt. Untouched prefills are always dropped (they live on screen only); pending
 * rows are ticked ("done"), kept as drafts ("draft") or dropped ("discard"). Ticked rows are always kept.
 */
export function resolveDrawer(state: DrawerState, choice: UntickedChoice): DrawerState {
  if (state.mode !== "strength") return state;
  const rows: DrawerRow[] = [];
  for (const r of state.rows) {
    if (r.completed) rows.push(r);
    else if (!isOwn(r) || choice === "discard") continue;
    else rows.push(choice === "done" ? { ...r, completed: true } : r);
  }
  return { ...state, rows };
}

// ---------------------------------------------------------------- tick saves the set (feature 031)

/**
 * FR-001–FR-003: a change that saves on its own. Ticking or unticking a set, or changing a ticked set's weight or reps.
 * Unticked edits, the equipment chip, adding or removing rows and cardio fields wait for a tick, Done or Save.
 */
export function autosaveFor(prev: DrawerState, next: DrawerState, action: DrawerAction): boolean {
  if (next === prev || next.mode !== "strength") return false;
  switch (action.type) {
    case "toggleDone":
      return true;
    case "weight":
    case "setWeight":
    case "reps":
    case "setReps":
      return next.rows[action.index]?.completed === true;
    default:
      return false;
  }
}

/** FR-004: what an automatic save sends: ticked rows plus the member's own unticked rows as draft sets (feature 025). */
export const syncBody = (state: DrawerState) => drawerToBody(resolveDrawer(state, "draft"));

/**
 * FR-009: one toast for all the saves made while a drawer was open. The latest save's PRs, streak and entry; league
 * points and raid kg added up; the rank from the latest save, flagged as changed if any save moved it; the program day
 * from the save that made it count.
 */
export function mergeSaveResults(a: GymSaveResult | null, b: GymSaveResult): GymSaveResult {
  if (!a) return b;
  const league =
    a.league || b.league
      ? {
          added: (a.league?.added ?? 0) + (b.league?.added ?? 0),
          rank: b.league?.rank ?? a.league?.rank ?? null,
          rankChanged: Boolean(a.league?.rankChanged || b.league?.rankChanged),
        }
      : null;
  const program = b.program?.newlyCounted ? b.program : a.program?.newlyCounted ? a.program : b.program;
  return { ...b, raidKg: a.raidKg + b.raidKg, league, program };
}

/** Validates a typed value before it becomes a `set*` action (FR-011, US2-6). */
export function commitTyped(field: "weight" | "reps" | "minutes" | "incline" | "speed" | "distance", raw: string): ParseResult {
  if (field === "weight") return parseWeight(raw);
  if (field === "reps") return parseReps(raw);
  if (field === "incline") return parseIncline(raw);
  if (field === "speed") return parseSpeed(raw);
  if (field === "distance") return parseDistance(raw);
  return parseMinutes(raw);
}

/** The PUT body: never includes totals (FR-014). */
export function drawerToBody(state: DrawerState): { sets: GymSet[] } | { minutes: number; inclinePct?: number; speedKmh?: number; distanceKm?: number } {
  if (state.mode === "cardio") {
    return {
      minutes: state.minutes,
      ...(state.inclinePct != null ? { inclinePct: state.inclinePct } : {}),
      ...(state.speedKmh != null ? { speedKmh: state.speedKmh } : {}),
      ...(state.distanceKm != null ? { distanceKm: state.distanceKm } : {}),
    };
  }
  return {
    sets: state.rows.map((r, i) => ({
      setNumber: i + 1,
      reps: r.reps,
      weightKg: r.weightKg,
      completed: r.completed,
      ...(r.equipment !== undefined ? { equipment: r.equipment } : {}),
      ...(r.oneArm ? { oneArm: true } : {}),
    })),
  };
}

/** Footer preview. Same functions the server uses. */
export function drawerTotals(state: DrawerState, exercise: DrawerExercise): { volumeKg: number | null; minutes: number; calories: number } {
  if (state.mode === "cardio") {
    const t = cardioEntryTotals({
      rateMinutes: exercise.rateMinutes ?? 1,
      rateCalories: exercise.rateCalories ?? 0,
      minutes: state.minutes,
      treadmill: exercise.treadmill
        ? { inclinePct: state.inclinePct, speedKmh: state.speedKmh, bodyWeightKg: exercise.bodyWeightKg ?? DEFAULT_BODY_WEIGHT_KG }
        : null,
      outdoor: exercise.distance ? { distanceKm: state.distanceKm, bodyWeightKg: exercise.bodyWeightKg ?? DEFAULT_BODY_WEIGHT_KG } : null,
    });
    return { volumeKg: null, ...t };
  }
  return gymTotals(state.rows);
}
