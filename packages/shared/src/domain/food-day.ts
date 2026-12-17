import { isEditableDay } from "./day";
import type { FastingView } from "./fasting";
import { canTransition, type PhotoStatus } from "./photo-entry";
import { MEALS, scaleCalories, scaleMacros, type Macros, type Meal } from "./nutrition";
import { sumItems, type FoodItem } from "./food-items";

export interface FoodEntry {
  entryId: string;
  source: "typed" | "standard" | "own" | "photo";
  foodId?: string;
  name: string;
  serving?: string;
  servings: number;
  calories: number;
  macros: Macros | null;
  /** Per-serving snapshot the entry was logged with (FR-008). For typed entries it equals the totals. */
  rate: { calories: number; macros: Macros | null };
  meal: Meal;
  /** Photo entries only (feature 005). `url` is a short-lived link added by the server. */
  photo?: { status: PhotoStatus; caption: string; url?: string };
  /** Feature 035: the foods in a typed or photo meal. When present, calories and macros are their sum. */
  items?: FoodItem[];
}

export interface MealGroup {
  meal: Meal;
  subtotal: number;
  entries: FoodEntry[];
}

export interface FoodLedger {
  eaten: number;
  burned: number;
  net: number;
  target: number;
  /** Optional daily protein target in grams (feature 004). */
  proteinTarget: number | null;
  /** target − net; negative means over the target. */
  remaining: number;
  macros: { protein: number; carbs: number; fat: number; entriesWithoutMacros: number };
  /** Photo entries still waiting for an analysis; they count in no total (feature 005). */
  pending: number;
}

export interface FoodDayView {
  date: string;
  today: string;
  timezone: string;
  editable: boolean;
  meals: MealGroup[];
  ledger: FoodLedger;
  /** Fasting tracker (today only, null when off). Optimistic changes keep it; the server view replaces it. */
  fasting?: FastingView | null;
}

export type FoodPatch = {
  name?: string;
  calories?: number;
  macros?: Macros | null;
  meal?: Meal;
  servings?: number;
  /** Pending photo entries only. */
  caption?: string;
  /** Typed and photo entries (feature 035): the new items (totals follow), or null to drop them. */
  items?: FoodItem[] | null;
};

export type FoodChange =
  | { type: "add"; entry: FoodEntry }
  | { type: "update"; entryId: string; patch: FoodPatch }
  | { type: "remove"; entryId: string };

/** Entry values for `servings` of a food with a per-serving rate. */
export function entryFromFood(food: { calories: number; macros: Macros | null }, servings: number) {
  return {
    servings,
    rate: { calories: food.calories, macros: food.macros },
    calories: scaleCalories(food.calories, servings),
    macros: scaleMacros(food.macros, servings),
  };
}

function assemble(
  head: Pick<FoodDayView, "date" | "today" | "timezone" | "editable">,
  target: number,
  proteinTarget: number | null,
  burned: number,
  entries: readonly FoodEntry[],
): FoodDayView {
  const isPending = (e: FoodEntry) => e.photo?.status === "pending";
  const meals: MealGroup[] = MEALS.map((meal) => {
    const list = entries.filter((e) => e.meal === meal);
    return { meal, subtotal: list.filter((e) => !isPending(e)).reduce((n, e) => n + e.calories, 0), entries: list };
  });
  const eaten = meals.reduce((n, m) => n + m.subtotal, 0);
  let p = 0;
  let c = 0;
  let f = 0;
  let without = 0;
  const pending = entries.filter(isPending).length;
  for (const e of entries) {
    if (isPending(e)) continue; // waiting for analysis: no calories, no macros, not "missing macros" either
    if (!e.macros) {
      without++;
      continue;
    }
    p += Math.round(e.macros.protein * 10);
    c += Math.round(e.macros.carbs * 10);
    f += Math.round(e.macros.fat * 10);
  }
  const net = eaten - burned;
  return {
    ...head,
    meals,
    ledger: {
      eaten,
      burned,
      net,
      target,
      proteinTarget,
      remaining: target - net,
      macros: { protein: p / 10, carbs: c / 10, fat: f / 10, entriesWithoutMacros: without },
      pending,
    },
  };
}

export function buildFoodDay(input: {
  date: string;
  today: string;
  timezone: string;
  target: number;
  proteinTarget?: number | null;
  burnedCalories: number;
  entries: readonly FoodEntry[];
}): FoodDayView {
  return assemble(
    { date: input.date, today: input.today, timezone: input.timezone, editable: isEditableDay(input.date, input.today) },
    input.target,
    input.proteinTarget ?? null,
    input.burnedCalories,
    input.entries,
  );
}

/** Pure change used by the optimistic client; list entries recompute from their own rate (clarification Q2). */
export function applyFoodChange(view: FoodDayView, change: FoodChange): FoodDayView {
  const current = view.meals.flatMap((m) => m.entries);
  let next: FoodEntry[];
  if (change.type === "add") {
    next = [...current, change.entry];
  } else if (change.type === "remove") {
    next = current.filter((e) => e.entryId !== change.entryId);
  } else {
    next = current.map((e) => {
      if (e.entryId !== change.entryId) return e;
      const p = change.patch;
      if (e.source === "photo" && e.photo) return applyPhotoPatch(e, e.photo, p);
      if (e.source === "typed") {
        const v = patchValues(e, p);
        return withItems({ ...e, name: p.name ?? e.name, meal: p.meal ?? e.meal, ...v.totals }, v.items);
      }
      const servings = p.servings ?? e.servings;
      return {
        ...e,
        meal: p.meal ?? e.meal,
        servings,
        calories: scaleCalories(e.rate.calories, servings),
        macros: scaleMacros(e.rate.macros, servings),
      };
    });
  }
  const { date, today, timezone, editable } = view;
  const out = assemble({ date, today, timezone, editable }, view.ledger.target, view.ledger.proteinTarget, view.ledger.burned, next);
  return view.fasting === undefined ? out : { ...out, fasting: view.fasting };
}

/** Photo entries: caption/meal while pending, calories/macros to fill by hand (manual) or correct (edited). */
function applyPhotoPatch(e: FoodEntry, photo: NonNullable<FoodEntry["photo"]>, p: FoodPatch): FoodEntry {
  const valuesChanged = p.calories !== undefined || p.macros !== undefined || p.items != null;
  const next: PhotoStatus = valuesChanged ? (photo.status === "pending" ? "manual" : "edited") : photo.status;
  const status = canTransition(photo.status, next, "user") ? next : photo.status;
  const v = patchValues(e, p);
  const caption = photo.status === "pending" && p.caption !== undefined ? p.caption : photo.caption;
  return withItems({ ...e, meal: p.meal ?? e.meal, ...v.totals, photo: { ...photo, status, caption } }, v.items);
}

/**
 * New totals and items for a typed or photo entry (feature 035): new items set the totals; a new total
 * without items, or items: null, drops the old items, since they would no longer add up.
 */
export function patchValues(
  e: Pick<FoodEntry, "calories" | "macros" | "items">,
  p: Pick<FoodPatch, "calories" | "macros" | "items">,
): { totals: { calories: number; macros: Macros | null; rate: { calories: number; macros: Macros | null } }; items: FoodItem[] | undefined } {
  if (p.items) {
    const s = sumItems(p.items);
    return { totals: { calories: s.calories, macros: s.macros, rate: { calories: s.calories, macros: s.macros } }, items: p.items };
  }
  const calories = p.calories ?? e.calories;
  const macros = p.macros === undefined ? e.macros : p.macros;
  const dropped = p.items === null || p.calories !== undefined || p.macros !== undefined;
  return { totals: { calories, macros, rate: { calories, macros } }, items: dropped ? undefined : e.items };
}

function withItems(e: FoodEntry, items: FoodItem[] | undefined): FoodEntry {
  const { items: _old, ...rest } = e;
  return items && items.length ? { ...rest, items } : rest;
}

/** Meal to preselect for today, from the user's local hour (clarification Q4). Display only. */
export function defaultMealForHour(hour: number): Meal {
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 18) return "snacks";
  return "dinner";
}

export function localHour(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).formatToParts(instant);
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0);
}
