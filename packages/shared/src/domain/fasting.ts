import { z } from "zod";
import { addDays, localDate } from "./day";
import { zonedInstant } from "./raid";

/**
 * Fasting tracker: personal only, derived on read from meal log times plus the member's manual start/end events.
 * Never earns points, streaks, titles or feed cards, and never appears on shared images.
 */

export const FASTING_PLANS = ["13:11", "14:10", "16:8", "18:6", "daily"] as const;
export const FastingPlanSchema = z.enum(FASTING_PLANS);
export type FastingPlan = z.infer<typeof FastingPlanSchema>;

/** "fasting hours:eating hours". Every plan resolves to one (`fastingRatio`); "daily" uses the member's own hours. */
export type PlanRatio = `${number}:${number}`;

/**
 * "Daily fast": one fast a day of the member's own length. Capped at FASTING_CAP_HOURS, since longer fasts are never
 * celebrated. A Daily fast counts for the day it **started**, even when it ends the next day (`hitDay`).
 */
export const DAILY_FAST_MIN_HOURS = 12;
export const DailyFastHoursSchema = z.number().int().min(DAILY_FAST_MIN_HOURS).max(20);
export const DEFAULT_DAILY_FAST_HOURS = 16;

/** At 20 h the card asks the member to eat and stops counting; longer fasts are never celebrated. */
export const FASTING_CAP_HOURS = 20;
/** A meal ends a running fast only this long after its start; a closer meal moves the start instead. */
export const FAST_MIN_GAP_HOURS = 8;
/** A start older than this is a guess (meals not logged): the card asks for the start time instead. */
export const FAST_STALE_HOURS = 24;
/** Entries under this many kcal never end a fast. */
export const FAST_FREE_KCAL = 10;
/** A water/black coffee/plain tea name is trusted only up to this many kcal ("Tea" at 80 kcal is chai). */
export const FAST_FREE_DRINK_KCAL = 20;

const HOUR_MS = 3_600_000;

export function planHours(plan: PlanRatio): { fast: number; eat: number } {
  const [fast, eat] = plan.split(":").map(Number) as [number, number];
  return { fast, eat };
}

export const WindowTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 12:30");

export const FastingSettingsSchema = z.object({
  enabled: z.boolean(),
  plan: FastingPlanSchema,
  /** Fasting hours of the "daily" plan (12–20); ignored by the fixed plans. Absent (older API) = 16. */
  dailyHours: DailyFastHoursSchema.default(DEFAULT_DAILY_FAST_HOURS),
  /** Usual time the eating window opens ("HH:mm", member's timezone); null = when the fasting hours are up. */
  windowOpensAt: WindowTimeSchema.nullable(),
  /** "Show squad I'm fasting today": a small marker on the Squad page, never hours or streaks. */
  showToSquad: z.boolean(),
  /** The one-time safety note was shown (set when the tracker is first turned on). */
  noteSeen: z.boolean(),
});
export type FastingSettings = z.infer<typeof FastingSettingsSchema>;

export const DEFAULT_FASTING_SETTINGS: FastingSettings = { enabled: false, plan: "16:8", dailyHours: DEFAULT_DAILY_FAST_HOURS, windowOpensAt: null, showToSquad: false, noteSeen: false };

/** The fasting:eating hours a plan stands for; "daily" = the member's own hours and the rest of the day to eat. */
export function fastingRatio(s: { plan: FastingPlan; dailyHours?: number }): PlanRatio {
  if (s.plan !== "daily") return s.plan;
  const fast = s.dailyHours ?? DEFAULT_DAILY_FAST_HOURS;
  return `${fast}:${24 - fast}`;
}

/** Which local day a fast counts for: the day it ended, or for "daily" the day it started. */
export type HitDay = "end" | "start";
export const hitDayOf = (plan: FastingPlan): HitDay => (plan === "daily" ? "start" : "end");

// ---------------------------------------------------------------- meals

/** Water, black coffee and plain tea (exact names, case and punctuation ignored, ≤ 20 kcal) never end a fast. */
const FAST_FREE_NAMES = new Set([
  "water",
  "sparkling water",
  "soda water",
  "lemon water",
  "black coffee",
  "coffee black",
  "americano",
  "espresso",
  "plain tea",
  "black tea",
  "green tea",
  "herbal tea",
  "tea",
]);
const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, " ").trim();

export interface MealLike {
  date: string;
  createdAt: string;
  name: string;
  calories: number;
  source: string;
  photo?: { status: string };
}

/** Does this food entry end a fast? A photo meal awaiting its estimate (0 kcal) always does. */
export function breaksFast(e: Pick<MealLike, "name" | "calories" | "source" | "photo">): boolean {
  if (e.source === "photo" && e.photo?.status === "pending") return true;
  if (e.calories < FAST_FREE_KCAL) return false;
  return !(e.calories <= FAST_FREE_DRINK_KCAL && FAST_FREE_NAMES.has(nameKey(e.name)));
}

/**
 * Meal times (ISO, ascending) from food entries. The log time is the meal time, so only entries logged on their own
 * local date count: last night's dinner logged this morning has no known time.
 */
export function mealTimes(entries: readonly MealLike[], timezone: string): string[] {
  return entries
    .filter((e) => breaksFast(e) && localDate(new Date(e.createdAt), timezone) === e.date)
    .map((e) => new Date(e.createdAt).toISOString())
    .sort();
}

// ---------------------------------------------------------------- timeline

/** A manual override. `at` = the moment it applies to (an edited start can be in the past); `setAt` = when it was made. */
export interface FastEvent {
  kind: "start" | "end";
  at: string;
  setAt: string;
}
export type FastSource = "meal" | "manual";
export interface Fast {
  startAt: string;
  endAt: string;
  source: FastSource;
}
export interface FastTimeline {
  fasts: Fast[];
  /** The running fast, if any. */
  current: { startAt: string; source: FastSource } | null;
  /** The open eating window, if any. */
  window: { openAt: string; closeAt: string } | null;
  lastMealAt: string | null;
}

export interface WalkInput {
  meals: readonly string[];
  events: readonly FastEvent[];
  plan: PlanRatio;
  windowOpensAt: string | null;
  timezone: string;
  now: Date;
}

const ms = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();

/** When an eating window opened at `openAt` closes: the usual window when the meal falls inside it, else open + eat hours. */
export function windowCloseAt(openAt: string, plan: PlanRatio, windowOpensAt: string | null, timezone: string): string {
  const eat = planHours(plan).eat * HOUR_MS;
  const natural = ms(openAt) + eat;
  if (!windowOpensAt) return iso(natural);
  const usual = ms(zonedInstant(localDate(new Date(openAt), timezone), windowOpensAt, timezone));
  return iso(ms(openAt) >= usual && ms(openAt) < usual + eat ? usual + eat : natural);
}

/** When the window opens for a fast that started at `startAt`: the usual time nearest to start + fast hours, else that moment. */
export function windowOpensFor(startAt: string, plan: PlanRatio, windowOpensAt: string | null, timezone: string): string {
  const natural = ms(startAt) + planHours(plan).fast * HOUR_MS;
  if (!windowOpensAt) return iso(natural);
  const day = localDate(new Date(natural), timezone);
  const candidates = [-1, 0, 1].map((k) => ms(zonedInstant(addDays(day, k), windowOpensAt, timezone)));
  const best = candidates.reduce((a, b) => (Math.abs(b - natural) < Math.abs(a - natural) ? b : a));
  return iso(best > ms(startAt) ? best : natural);
}

/**
 * Walk meals and manual events in time order:
 * - a meal ends a running fast at its time when the fast ran at least FAST_MIN_GAP_HOURS, and opens the eating window;
 *   a closer meal moves the start (a late snack after the window closed);
 * - when the window closes, the fast starts at the last meal in it (or the opening time if none was logged);
 * - a manual start begins a fast at `at` and overrides meals logged between `at` and when it was set;
 * - a manual end ends the running fast and opens the window.
 */
export function walkFasts(input: WalkInput): FastTimeline {
  const { plan, windowOpensAt, timezone } = input;
  const starts = input.events.filter((e) => e.kind === "start");
  const meals = input.meals.filter((m) => !starts.some((s) => ms(m) > ms(s.at) && ms(m) < ms(s.setAt)));
  type Step = { at: number; kind: "meal" | "start" | "end" };
  const steps: Step[] = [
    ...meals.map((m) => ({ at: ms(m), kind: "meal" as const })),
    ...input.events.map((e) => ({ at: ms(e.at), kind: e.kind })),
  ].sort((a, b) => a.at - b.at || (a.kind === "meal" ? -1 : 1));

  const fasts: Fast[] = [];
  let current: FastTimeline["current"] = null;
  let window: FastTimeline["window"] = null;
  let lastMeal: number | null = null;

  const closeWindowBefore = (t: number) => {
    if (window && t >= ms(window.closeAt)) {
      const open = ms(window.openAt);
      current = { startAt: iso(lastMeal !== null && lastMeal >= open ? lastMeal : open), source: "meal" };
      window = null;
    }
  };
  const endFast = (t: number) => {
    fasts.push({ startAt: current!.startAt, endAt: iso(t), source: current!.source });
    current = null;
    window = { openAt: iso(t), closeAt: windowCloseAt(iso(t), plan, windowOpensAt, timezone) };
  };

  for (const s of steps) {
    closeWindowBefore(s.at);
    if (s.kind === "meal") {
      if (!window) {
        if (current && s.at - ms(current.startAt) >= FAST_MIN_GAP_HOURS * HOUR_MS) endFast(s.at);
        else current = { startAt: iso(s.at), source: "meal" };
      }
      lastMeal = s.at;
    } else if (s.kind === "start") {
      current = { startAt: iso(s.at), source: "manual" };
      window = null;
    } else if (current && s.at > ms(current.startAt)) {
      endFast(s.at);
    }
  }
  closeWindowBefore(input.now.getTime());
  return { fasts, current, window, lastMealAt: lastMeal === null ? null : iso(lastMeal) };
}

/**
 * Local dates of the fasts that reached the plan ("window hit"): the day each ended, or with `by: "start"` (Daily fast)
 * the day each started. A Set, so a day counts once.
 */
export function windowHitDates(fasts: readonly Fast[], plan: PlanRatio, timezone: string, by: HitDay = "end"): Set<string> {
  const need = planHours(plan).fast * HOUR_MS;
  return new Set(fasts.filter((f) => ms(f.endAt) - ms(f.startAt) >= need).map((f) => localDate(new Date(by === "start" ? f.startAt : f.endAt), timezone)));
}

export function countHits(hits: ReadonlySet<string>, from: string, to: string): number {
  let n = 0;
  for (const d of hits) if (d >= from && d <= to) n++;
  return n;
}

/** Fasted today, for the opt-in squad marker: a fast that reached the plan ended today, or the running one reached it. */
export function fastedToday(t: FastTimeline, plan: PlanRatio, now: Date, timezone: string, by: HitDay = "end"): boolean {
  const today = localDate(now, timezone);
  if (windowHitDates(t.fasts, plan, timezone, by).has(today)) return true;
  return t.current !== null && now.getTime() - ms(t.current.startAt) >= planHours(plan).fast * HOUR_MS && now.getTime() - ms(t.current.startAt) < FAST_STALE_HOURS * HOUR_MS;
}

// ---------------------------------------------------------------- coach

/** First-meal protein: about a quarter of the member's target, as a 10 g range (40–50 g without a target). */
export function proteinTip(proteinTarget: number | null): { lo: number; hi: number } {
  if (!proteinTarget) return { lo: 40, hi: 50 };
  const lo = Math.max(10, Math.round(proteinTarget / 4 / 5) * 5);
  return { lo, hi: lo + 10 };
}

/** Logged calories below half the target on each of the given days (each day must have something logged). */
export function lowIntake(days: readonly { logged: boolean; eaten: number }[], target: number): boolean {
  return days.length > 0 && days.every((d) => d.logged && d.eaten < target / 2);
}

// ---------------------------------------------------------------- live display

export type FastingDisplayState = "fasting" | "reached" | "cap" | "window" | "unknown" | "stale";

/** What the card shows at `nowMs`, from the server view (the client ticks between refreshes). */
export function fastingDisplay(
  v: { phase: "fasting" | "window" | "unknown"; startAt: string | null; closesAt: string | null; fastHours: number },
  nowMs: number,
): { state: FastingDisplayState; elapsedMin: number; progress: number } {
  if (v.phase === "window") {
    return { state: v.closesAt && nowMs >= ms(v.closesAt) ? "stale" : "window", elapsedMin: 0, progress: 0 };
  }
  if (v.phase === "unknown" || !v.startAt) return { state: "unknown", elapsedMin: 0, progress: 0 };
  const capMin = FASTING_CAP_HOURS * 60;
  const elapsedMin = Math.max(0, Math.min(capMin, Math.floor((nowMs - ms(v.startAt)) / 60_000)));
  if (nowMs - ms(v.startAt) >= FAST_STALE_HOURS * HOUR_MS) return { state: "unknown", elapsedMin: 0, progress: 0 };
  const progress = Math.min(1, elapsedMin / (v.fastHours * 60));
  const state = elapsedMin >= capMin ? "cap" : elapsedMin >= v.fastHours * 60 ? "reached" : "fasting";
  return { state, elapsedMin, progress };
}

// ---------------------------------------------------------------- view (GET /food, today only)

export const FastingViewSchema = z.strictObject({
  plan: FastingPlanSchema,
  fastHours: z.number().int(),
  eatHours: z.number().int(),
  phase: z.enum(["fasting", "window", "unknown"]),
  /** Running fast: its start, where it came from and when the window opens. */
  startAt: z.iso.datetime().nullable(),
  source: z.enum(["meal", "manual"]).nullable(),
  opensAt: z.iso.datetime().nullable(),
  /** Open window: when it closes. */
  closesAt: z.iso.datetime().nullable(),
  lastMealAt: z.iso.datetime().nullable(),
  /** Days in the last 7 (today included) on which a fast that reached the plan ended (Daily fast: started). */
  last7Hit: z.number().int().min(0).max(7),
  /** Monday only: the same count for last week (Mon–Sun), for the recap line. */
  lastWeekHit: z.number().int().min(0).max(7).nullable(),
  proteinTip: z.strictObject({ lo: z.number().int(), hi: z.number().int() }),
  /** Logged calories under half the target 3 days running: suggest eating to target instead of fasting tips. */
  lowIntake: z.boolean(),
});
export type FastingView = z.infer<typeof FastingViewSchema>;

export interface FastingViewInput {
  settings: Pick<FastingSettings, "plan" | "windowOpensAt"> & { dailyHours?: number };
  /** Food entries from today − 8 to today. */
  entries: readonly MealLike[];
  events: readonly FastEvent[];
  now: Date;
  timezone: string;
  target: number;
  proteinTarget: number | null;
}

export function buildFastingView(input: FastingViewInput): FastingView {
  const { settings, timezone, now } = input;
  const { windowOpensAt } = settings;
  const ratio = fastingRatio(settings);
  const { fast, eat } = planHours(ratio);
  const today = localDate(now, timezone);
  const t = walkFasts({ meals: mealTimes(input.entries, timezone), events: input.events, plan: ratio, windowOpensAt, timezone, now });
  const hits = windowHitDates(t.fasts, ratio, timezone, hitDayOf(settings.plan));
  const isMonday = new Date(`${today}T00:00:00Z`).getUTCDay() === 1;

  const days = [1, 2, 3].map((k) => {
    const date = addDays(today, -k);
    const list = input.entries.filter((e) => e.date === date);
    const eaten = list.filter((e) => !(e.source === "photo" && e.photo?.status === "pending")).reduce((s, e) => s + e.calories, 0);
    return { logged: list.length > 0, eaten };
  });

  const stale = t.current !== null && now.getTime() - ms(t.current.startAt) >= FAST_STALE_HOURS * HOUR_MS;
  const phase = t.window ? "window" : t.current && !stale ? "fasting" : "unknown";
  return {
    plan: settings.plan,
    fastHours: fast,
    eatHours: eat,
    phase,
    startAt: phase === "fasting" ? t.current!.startAt : null,
    source: phase === "fasting" ? t.current!.source : null,
    opensAt: phase === "fasting" ? windowOpensFor(t.current!.startAt, ratio, windowOpensAt, timezone) : null,
    closesAt: phase === "window" ? t.window!.closeAt : null,
    lastMealAt: t.lastMealAt,
    last7Hit: countHits(hits, addDays(today, -6), today),
    lastWeekHit: isMonday ? countHits(hits, addDays(today, -7), addDays(today, -1)) : null,
    proteinTip: proteinTip(input.proteinTarget),
    lowIntake: lowIntake(days, input.target),
  };
}
