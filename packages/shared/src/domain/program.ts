import { variantOf } from "./equipment";
import { addDays, daysBetween } from "./day";
import { e1rm } from "./pr";
import { isWorkingSet, type SquadEntry } from "./squad";

/**
 * Feature 027 (squad programs). Pure rules; see specs/027-squad-programs/spec.md "Counting rules" and research.md.
 * Status follows the squad calendar (R1); counted days are derived from existing logs (R2, R5); calories are never an
 * input, so eating more can never earn a day (constitution V).
 */

export const PROGRAM_LIMITS = {
  nameMax: 40,
  pitchMax: 200,
  minDays: 7,
  maxDays: 60,
  leadDays: 90,
  maxSections: 8,
  sectionTitleMax: 60,
  sectionBodyMax: 2000,
  weekFocusMax: 80,
  maxUpcoming: 3,
  mealsMin: 1,
  mealsMax: 5,
  stepsMin: 1000,
  stepsMax: 50000,
  goalKgMin: 0.5,
  goalKgMax: 10,
} as const;
/** Members may join until day 7 (S + 6). */
export const PROGRAM_JOIN_DAYS = 7;
/** Results settle 2 days after the last day: members can still edit those days (edit window). */
export const PROGRAM_SETTLE_DAYS = 2;
/** An ended program stays on the Squad card this long. */
export const PROGRAM_CARD_DAYS = 7;
export const PROGRAM_MILESTONES = [7, 14] as const;
/** Losing more than this per week (7-day averages) suggests eating a bit more (FR-019). */
export const QUICK_LOSS_KG = 1.0;

export type CheckId = "meals" | "moved" | "protein" | "steps";
export const CHECK_IDS: readonly CheckId[] = ["meals", "moved", "protein", "steps"];

export interface ProgramChecks {
  meals?: { min: number };
  moved?: true;
  protein?: true;
  steps?: { min: number };
}
export type ProgramGoal = { type: "lose"; kg: number } | { type: "protein" } | { type: "habit" };
export type ProgramStatus = "draft" | "upcoming" | "live" | "settling" | "ended" | "cancelled";
export interface ProgramSection {
  title: string;
  body: string;
}
export interface ProgramTargets {
  dailyCalorieTarget: number;
  dailyProteinTarget: number;
}

export interface Program {
  programId: string;
  squadId: string;
  name: string;
  pitch: string;
  /** Squad-timezone calendar date S. */
  startDate: string;
  lengthDays: number;
  checks: ProgramChecks;
  /** Counted days that clear the full program (R4). */
  clearDays: number;
  sections: ProgramSection[];
  /** Index = program week − 1. */
  weekFocus: string[];
  suggestedTargets: ProgramTargets | null;
  publishedAt?: string;
  cancelledAt?: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

type Dated = Pick<Program, "startDate" | "lengthDays">;

export const programEndDate = (p: Dated) => addDays(p.startDate, p.lengthDays - 1);
export const joinUntil = (p: Dated) => addDays(p.startDate, PROGRAM_JOIN_DAYS - 1);

/** R1: derived from the squad-timezone date on every read; no scheduler. */
export function programStatus(p: Pick<Program, "startDate" | "lengthDays" | "publishedAt" | "cancelledAt">, squadToday: string): ProgramStatus {
  if (p.cancelledAt) return "cancelled";
  if (!p.publishedAt) return "draft";
  const end = programEndDate(p);
  if (squadToday < p.startDate) return "upcoming";
  if (squadToday <= end) return "live";
  if (squadToday <= addDays(end, PROGRAM_SETTLE_DAYS)) return "settling";
  return "ended";
}

/** Program day n for a date inside the program, else null. */
export function programDay(p: Dated, date: string): number | null {
  const n = daysBetween(p.startDate, date) + 1;
  return n >= 1 && n <= p.lengthDays ? n : null;
}

/** A member's window: their join day to the last program day. */
export function memberWindow(joinDate: string, p: Dated): { from: string; to: string; days: number } {
  const from = joinDate > p.startDate ? joinDate : p.startDate;
  const to = programEndDate(p);
  return { from, to, days: Math.max(0, daysBetween(from, to) + 1) };
}

/**
 * The join date to store on a (re)join: the start when joining before it, else the member's today. A rejoin keeps its
 * first join date, unless that date is later than a join today would give: the start was moved earlier after they
 * joined, and keeping it would start their window in the future.
 */
export function joinDateFor(startDate: string, memberToday: string, existing?: string | null): string {
  const fresh = memberToday > startDate ? memberToday : startDate;
  return existing && existing <= fresh ? existing : fresh;
}

/** ceil(clearDays × windowDays ÷ lengthDays), in integers (no float rounding traps). */
export const clearTarget = (clearDays: number, windowDays: number, lengthDays: number) => Math.floor((clearDays * windowDays + lengthDays - 1) / lengthDays);
export const defaultClearDays = (lengthDays: number) => Math.floor((2 * lengthDays + 2) / 3);
export const minClearDays = (lengthDays: number) => Math.floor((lengthDays + 1) / 2);

// ---------------------------------------------------------------- day checks (R5)

export interface DayFacts {
  /** Distinct meals with an entry (pending photos included: the member did log). */
  mealsLogged: number;
  workoutDay: boolean;
  /** Synced steps, null when nothing synced. */
  steps: number | null;
  stepGoal: number;
  protein: number;
  /** The member's confirmed protein target, else null. */
  proteinTarget: number | null;
}

export interface DayResult {
  passed: Partial<Record<CheckId, boolean>>;
  counts: boolean;
}

function passes(id: CheckId, checks: ProgramChecks, f: DayFacts): boolean {
  switch (id) {
    case "meals":
      return f.mealsLogged >= (checks.meals?.min ?? 0);
    case "moved":
      return f.workoutDay || (f.steps !== null && f.steps >= f.stepGoal);
    case "protein":
      return f.proteinTarget !== null && f.protein >= f.proteinTarget;
    case "steps":
      return f.steps !== null && f.steps >= (checks.steps?.min ?? 0);
  }
}

export const activeChecks = (checks: ProgramChecks): CheckId[] => CHECK_IDS.filter((id) => checks[id] !== undefined);

export function dayResult(checks: ProgramChecks, f: DayFacts): DayResult {
  const ids = activeChecks(checks);
  const passed = Object.fromEntries(ids.map((id) => [id, passes(id, checks, f)])) as DayResult["passed"];
  return { passed, counts: ids.length > 0 && ids.every((id) => passed[id]) };
}

/** What's still open today, for the member's own card (FR-011). */
export function openChecks(checks: ProgramChecks, f: DayFacts): { open: CheckId[]; mealsNeeded: number } {
  const open = activeChecks(checks).filter((id) => !passes(id, checks, f));
  const mealsNeeded = checks.meals ? Math.max(0, checks.meals.min - f.mealsLogged) : 0;
  return { open, mealsNeeded };
}

/** R3: recomputed dates replace their old result; every other date is history and stays. */
export function mergeCounted(prev: readonly string[], fresh: ReadonlyMap<string, boolean>): string[] {
  const out = new Set(prev.filter((d) => !fresh.has(d)));
  for (const [d, counts] of fresh) if (counts) out.add(d);
  return [...out].sort();
}

// ---------------------------------------------------------------- milestones (R6)

export interface Milestones {
  d7?: string;
  d14?: string;
}
export interface MilestoneState {
  milestones: Milestones;
  clearedAt: string | null;
}
/** Which program feed moments should exist (besides "joined"). */
export interface WantedMoments {
  d7: boolean;
  d14: boolean;
  cleared: boolean;
}

/**
 * Stickers (milestones) and cleared are recorded once, at the date of the counted day that reached them, and kept
 * forever (FR-020). Feed moments follow the current count until cleared; after that every moment stays (FR-015).
 */
export function milestoneChanges(prev: MilestoneState, counted: readonly string[], target: number, lengthDays: number): MilestoneState & { feed: WantedMoments } {
  const n = counted.length;
  const milestones: Milestones = { ...prev.milestones };
  if (n >= 7 && !milestones.d7) milestones.d7 = counted[6]!;
  if (lengthDays >= 14 && n >= 14 && !milestones.d14) milestones.d14 = counted[13]!;
  const clearedAt = prev.clearedAt ?? (target > 0 && n >= target ? counted[target - 1]! : null);
  const cleared = clearedAt !== null;
  return {
    milestones,
    clearedAt,
    feed: { d7: n >= 7 || (cleared && !!milestones.d7), d14: lengthDays >= 14 && (n >= 14 || (cleared && !!milestones.d14)), cleared },
  };
}

// ---------------------------------------------------------------- admin rules (R11)

export interface ProgramIssue {
  field: string;
  message: string;
}

const overlaps = (a: Dated, b: Dated) => a.startDate <= programEndDate(b) && b.startDate <= programEndDate(a);

/**
 * Field rules for a program as it would be saved. `publishing` adds the squad rules: no date overlap with another
 * published program (so at most one is live) and at most 3 upcoming. Drafts hold no slot.
 */
export function validateProgram(p: Program, others: readonly Program[], squadToday: string, publishing: boolean): ProgramIssue[] {
  const L = PROGRAM_LIMITS;
  const issues: ProgramIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });
  if (!p.name.trim() || p.name.length > L.nameMax) add("name", `Name must be 1–${L.nameMax} characters`);
  if (p.pitch.length > L.pitchMax) add("pitch", `Pitch is at most ${L.pitchMax} characters`);
  if (!Number.isInteger(p.lengthDays) || p.lengthDays < L.minDays || p.lengthDays > L.maxDays) add("lengthDays", `Length must be ${L.minDays}–${L.maxDays} days`);
  if (p.startDate < squadToday) add("startDate", "Start can't be in the past");
  else if (p.startDate > addDays(squadToday, L.leadDays)) add("startDate", `Start must be within ${L.leadDays} days`);
  const minClear = minClearDays(p.lengthDays);
  if (!Number.isInteger(p.clearDays) || p.clearDays < minClear || p.clearDays > p.lengthDays) add("clearDays", `Clear days must be ${minClear}–${p.lengthDays}`);
  if (activeChecks(p.checks).length === 0) add("checks", "Choose at least one check");
  if (p.sections.length < 1 || p.sections.length > L.maxSections) add("sections", `Add 1–${L.maxSections} guideline sections`);
  if (p.weekFocus.length > Math.ceil(p.lengthDays / 7)) add("weekFocus", "One focus line per program week at most");
  if (!publishing) return issues;
  const live = others.filter((o) => o.programId !== p.programId && o.publishedAt && !o.cancelledAt);
  if (live.some((o) => overlaps(o, p))) add("startDate", "Dates overlap another program");
  if (live.filter((o) => programStatus(o, squadToday) === "upcoming").length >= L.maxUpcoming) add("publish", `At most ${L.maxUpcoming} upcoming programs`);
  return issues;
}

/** Once live: dates, checks and clear days are locked; ended or cancelled programs are read-only (FR-004). */
export function lockedProgramChanges(prev: Program, next: Program, status: ProgramStatus): ProgramIssue[] {
  if (status === "ended" || status === "cancelled") return [{ field: "status", message: "This program can no longer change" }];
  if (status !== "live" && status !== "settling") return [];
  const locked: (keyof Program)[] = ["startDate", "lengthDays", "checks", "clearDays"];
  return locked
    .filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]))
    .map((field) => ({ field, message: "Locked once the program has started" }));
}

// ---------------------------------------------------------------- joining (R10)

export type JoinCheck = "ok" | "JOIN_CLOSED" | "IN_PROGRAM";
const ACTIVE: readonly ProgramStatus[] = ["upcoming", "live", "settling"];

/** One program at a time; joining closes after day 7. Rejoining the same program is fine. */
export function canJoin(p: Program, squadToday: string, memberships: readonly { program: Program; left: boolean }[]): JoinCheck {
  const status = programStatus(p, squadToday);
  if (!(status === "upcoming" || (status === "live" && squadToday <= joinUntil(p)))) return "JOIN_CLOSED";
  const busy = memberships.some((m) => !m.left && m.program.programId !== p.programId && ACTIVE.includes(programStatus(m.program, squadToday)));
  return busy ? "IN_PROGRAM" : "ok";
}

// ---------------------------------------------------------------- weeks, summaries, hints (R8)

export interface ProgramWeek {
  week: number;
  from: string;
  to: string;
}

export function programWeeks(p: Dated): ProgramWeek[] {
  const out: ProgramWeek[] = [];
  const end = programEndDate(p);
  for (let w = 0; w * 7 < p.lengthDays; w++) {
    const from = addDays(p.startDate, w * 7);
    const to = addDays(from, 6);
    out.push({ week: w + 1, from, to: to > end ? end : to });
  }
  return out;
}

export interface WeighIn {
  date: string;
  weightKg: number;
}
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Mean of day averages over the 7 days ending `date`; null without a weigh-in. */
export function sevenDayAverage(weighIns: readonly WeighIn[], date: string): number | null {
  const from = addDays(date, -6);
  const byDay = new Map<string, number[]>();
  for (const w of weighIns) if (w.date >= from && w.date <= date) byDay.set(w.date, [...(byDay.get(w.date) ?? []), w.weightKg]);
  if (byDay.size === 0) return null;
  const days = [...byDay.values()].map((v) => v.reduce((a, b) => a + b, 0) / v.length);
  return days.reduce((a, b) => a + b, 0) / days.length;
}

export interface ProgramSession {
  date: string;
  workoutId: string;
  improved: boolean;
  declined: boolean;
}

/** Gym strength sessions with a working set, each against the previous session of the same exercise (top set). */
export function sessionTrend(entries: readonly SquadEntry[]): ProgramSession[] {
  const sorted = entries.filter((e) => e.kind === "gym" && e.exerciseKind !== "cardio" && (e.sets ?? []).some(isWorkingSet)).sort((a, b) => a.date.localeCompare(b.date));
  const last = new Map<string, number>();
  return sorted.map((e) => {
    // Feature 029: each equipment/arm variant is compared with its own previous session; unclassified sets share one.
    const top = new Map<string, number>();
    for (const s of (e.sets ?? []).filter(isWorkingSet)) {
      const key = `${e.workoutId}|${variantOf(s) ?? ""}`;
      top.set(key, Math.max(top.get(key) ?? 0, e1rm(s.weightKg, s.reps) ?? s.weightKg));
    }
    let improved = false;
    let declined = false;
    for (const [key, score] of top) {
      const prev = last.get(key);
      last.set(key, score);
      if (prev !== undefined && score > prev) improved = true;
      if (prev !== undefined && score < prev) declined = true;
    }
    return { date: e.date, workoutId: e.workoutId, improved, declined: declined && !improved };
  });
}

export type ProgramHint = "quick_loss" | "recovery";

/** At most one hint: quick loss first, else recovery over the 14 days ending `weekEnd` (FR-019). */
export function programHint(weekChangeKg: number | null, sessions: readonly ProgramSession[], weekEnd: string): ProgramHint | null {
  if (weekChangeKg !== null && weekChangeKg < -QUICK_LOSS_KG) return "quick_loss";
  const from = addDays(weekEnd, -13);
  const recent = sessions.filter((s) => s.date >= from && s.date <= weekEnd);
  const days = new Set(recent.map((s) => s.date)).size;
  if (days >= 4 && !recent.some((s) => s.improved) && recent.filter((s) => s.declined).length >= 2) return "recovery";
  return null;
}

export interface WeekSummary {
  week: number;
  from: string;
  to: string;
  counted: number;
  days: number;
  liftsImproved: number;
  proteinDays: number | null;
  weightChangeKg: number | null;
  hint: ProgramHint | null;
}

export function weekSummary(input: {
  week: ProgramWeek;
  windowFrom: string;
  counted: readonly string[];
  weighIns: readonly WeighIn[];
  sessions: readonly ProgramSession[];
  proteinDays: number | null;
}): WeekSummary {
  const { week, windowFrom } = input;
  const from = windowFrom > week.from ? windowFrom : week.from;
  const days = from > week.to ? 0 : daysBetween(from, week.to) + 1;
  const now = sevenDayAverage(input.weighIns, week.to);
  const before = sevenDayAverage(input.weighIns, addDays(week.from, -1));
  const weightChangeKg = now !== null && before !== null ? round1(now - before) : null;
  return {
    week: week.week,
    from: week.from,
    to: week.to,
    counted: input.counted.filter((d) => d >= from && d <= week.to).length,
    days,
    liftsImproved: input.sessions.filter((s) => s.improved && s.date >= week.from && s.date <= week.to).length,
    proteinDays: input.proteinDays,
    weightChangeKg,
    hint: programHint(weightChangeKg, input.sessions, week.to),
  };
}

/** Lose-weight progress: baseline = 7-day average up to the join day, else the first weigh-in in the window (FR-018). */
export function programGoalProgress(goal: ProgramGoal, joinDate: string, weighIns: readonly WeighIn[], today: string): { type: "lose"; kg: number; changeKg: number | null } | null {
  if (goal.type !== "lose") return null;
  let baseline = sevenDayAverage(weighIns, joinDate);
  if (baseline === null) {
    const first = [...weighIns].filter((w) => w.date >= joinDate && w.date <= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    baseline = first ? sevenDayAverage(weighIns.filter((w) => w.date === first.date), first.date) : null;
  }
  const current = sevenDayAverage(weighIns, today);
  return { type: "lose", kg: goal.kg, changeKg: baseline !== null && current !== null ? round1(current - baseline) : null };
}
