import {
  EntryPatchSchema,
  findStandardFood,
  formatLogId,
  isEditableDay,
  itemLine,
  itemsTotalProblem,
  sumItems,
  exerciseNameKey,
  normalizeWorkoutName,
  paceKmh,
  parseLogId,
  STANDARD_FOODS,
  summarize,
  UpdateWorkoutCaloriesInputSchema,
  UpdateWorkoutCaloriesShape,
  UpsertFoodInputSchema,
  UpsertFoodShape,
  UpsertWorkoutInputSchema,
  UpsertWorkoutShape,
  type EntryCreate,
  type FoodItem,
  type GymEntryPut,
  type UpsertFoodInput, resolveGymExercise } from "@calci/shared";
import { createFoodEntry, patchFoodEntry } from "../food-write";
import { ENTRY_ID_PATTERN } from "../food-repo";
import { getLibrary } from "../gym-library";
import { saveGymEntry, type WriteFailure } from "../gym-save";
import { describeIssues, fail, stripUnknown, type Tool, type ToolContext, type ToolResult } from "./types";

/**
 * AI write tools (feature 007). They act only as the key's member, only on the member's edit window
 * (today and the 2 previous days, clarification Q1), and go through the same rules as the app (research R1).
 * Nothing written here is logged.
 */

export const NOT_FOUND = "Log not found";
export const STALE = "This log changed since you read it; call get_full_context again.";

/** Error text when the member could not change `date` either, or null when it is writable. */
export function writableDateProblem(date: string, today: string): string | null {
  if (date > today) return "Date cannot be in the future";
  if (!isEditableDay(date, today)) return "That day can no longer be changed (only today and the 2 previous days).";
  return null;
}

/** Day burned total, as the Workouts and Food screens compute it. */
async function burnedOn(ctx: ToolContext, date: string) {
  return summarize(await ctx.deps.workouts.listEntriesForDay(ctx.userId, date)).totalCalories;
}

const updateWorkoutCalories: Tool = {
  name: "update_workout_calories",
  description:
    "Replaces the app's simple estimate for one logged workout (gym exercise or activity) with your own calories and duration, plus a one-line reason the member sees next to an \"AI adjusted\" badge. Use the member's body weight from get_full_context. Sets and volume are not changed. The day's burned total and the food ledger follow automatically. Only today and the 2 previous days can be changed; if the member edits the workout later, the app's estimate comes back.",
  shape: UpdateWorkoutCaloriesShape,
  async run(args, ctx) {
    const parsed = UpdateWorkoutCaloriesInputSchema.safeParse(stripUnknown(args, UpdateWorkoutCaloriesShape));
    if (!parsed.success) return fail(describeIssues(parsed.error));
    const { logId, updatedCalories, updatedDurationMins, reasoning } = parsed.data;
    const ref = parseLogId(logId);
    if (!ref) return fail(NOT_FOUND);
    const problem = writableDateProblem(ref.date, ctx.today);
    if (problem) return fail(problem);

    const entry = await ctx.deps.workouts.getEntry(ctx.userId, ref.date, ref.id);
    if (!entry) return fail(NOT_FOUND);
    const before = await burnedOn(ctx, ref.date);
    const result = await ctx.deps.workouts.setAiAdjustment(
      ctx.userId,
      ref.date,
      ref.id,
      { minutes: updatedDurationMins, calories: updatedCalories, aiNote: reasoning },
      entry.updatedAt,
      ctx.deps.now().toISOString(),
    );
    if (result === "missing") return fail(NOT_FOUND);
    if (result === "conflict") return fail(STALE);
    const after = before - entry.calories + updatedCalories;
    return {
      text:
        `Updated ${entry.name} on ${ref.date}: ${entry.calories} → ${updatedCalories} kcal, ` +
        `${entry.minutes} → ${updatedDurationMins} min. Day burned: ${before} → ${after} kcal.`,
    };
  },
};

/** A write failure from the shared services, as tool text: the general message plus the field detail, if any. */
function failWrite(f: WriteFailure): ToolResult {
  const detail = f.fields ? Object.values(f.fields)[0] : undefined;
  return fail(detail && detail !== f.message ? `${f.message}: ${detail}` : f.message);
}

const nf = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const km = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

const upsertWorkoutLog: Tool = {
  name: "upsert_workout_log",
  description:
    "Logs a gym exercise for the member, or replaces that exercise's entry for the day (one entry per exercise per day). exercise: an id (gx-..., gc-...) or the exact exercise name. Strength exercises take sets (reps, weightKg = the number written on the equipment: one dumbbell, bar plus plates, the stack pin, or added kg for bodyweight) plus optional equipment and oneArm (omitted = the exercise's default, both arms); completed defaults to true; unticked sets are drafts and count toward nothing); cardio exercises take minutes (Incline Treadmill Walk also takes optional inclinePct and speedKmh; Outdoor Walk takes optional distanceKm). For a walk recorded in Apple Fitness, Apple Health or a similar app (e.g. a screenshot the member shares), log exercise \"Outdoor Walk\" with the workout time as whole minutes and the distance in km, on the date the workout shows; not as an activity or as daily steps. Minutes, calories and volume are computed by the app, so do not send them. With distanceKm (or both inclinePct and speedKmh) the app already uses the member's body weight and pace, so don't re-estimate; otherwise you may call update_workout_calories afterwards for a body-weight-based estimate. One entry per exercise per day: for two walks on one day, send the combined minutes and distance. Only today and the 2 previous days.",
  shape: UpsertWorkoutShape,
  async run(args, ctx) {
    const parsed = UpsertWorkoutInputSchema.safeParse(stripUnknown(args, UpsertWorkoutShape));
    if (!parsed.success) return fail(describeIssues(parsed.error));
    const { date, exercise, sets, equipment, oneArm, minutes, inclinePct, speedKmh, distanceKm } = parsed.data;
    const problem = writableDateProblem(date, ctx.today);
    if (problem) return fail(problem);

    const [own, library] = await Promise.all([ctx.deps.gym.listOwnExercises(ctx.userId), getLibrary(ctx.deps)]);
    // Feature 029: old ids and names land on the merged exercise with what the old one implied.
    const found = resolveGymExercise(exercise, own, library);
    if (!found) {
      const q = exerciseNameKey(exercise);
      const words = q.split(" ").filter((w) => w.length > 2);
      const close = [...library.map((e) => e.name), ...own.filter((e) => !e.removedAt).map((e) => e.name)]
        .filter((n) => words.some((w) => exerciseNameKey(n).includes(w)))
        .slice(0, 5);
      return fail(`Exercise not found.${close.length ? ` Close matches: ${close.join(", ")}.` : ""}`);
    }
    if (sets && minutes !== undefined) return fail("Give sets for a strength exercise or minutes for cardio, not both");
    if (!sets && minutes === undefined) return fail("Give sets (strength) or minutes (cardio)");

    const body: GymEntryPut = sets
      ? {
          sets: sets.map((s, i) => {
            const used = s.equipment ?? equipment ?? found.equipment;
            const arm = s.oneArm ?? oneArm ?? found.oneArm;
            return { setNumber: i + 1, reps: s.reps, weightKg: s.weightKg, completed: s.completed ?? true, ...(used ? { equipment: used } : {}), ...(arm !== undefined ? { oneArm: arm } : {}) };
          }),
        }
      : {
          minutes: minutes!,
          ...(inclinePct !== undefined ? { inclinePct } : {}),
          ...(speedKmh !== undefined ? { speedKmh } : {}),
          ...(distanceKm !== undefined ? { distanceKm } : {}),
        };
    const saved = await saveGymEntry(ctx.userId, date, found.exerciseId, body, ctx.deps);
    if (!saved.ok) return failWrite(saved);
    const e = saved.entry;
    const tread = [e.inclinePct !== undefined ? `${nf.format(e.inclinePct)}% incline` : "", e.speedKmh !== undefined ? `${nf.format(e.speedKmh)} km/h` : ""].filter(Boolean);
    const walk = e.distanceKm !== undefined ? `, ${km.format(e.distanceKm)} km (${nf.format(paceKmh(e.distanceKm, e.minutes))} km/h)` : "";
    const detail = e.sets
      ? `${e.sets.length} ${e.sets.length === 1 ? "set" : "sets"}, ${nf.format(e.volumeKg ?? 0)} kg volume`
      : `${e.minutes} min${tread.length ? ` at ${tread.join(", ")}` : ""}${walk}`;
    return { text: `Saved ${e.name} on ${date}: ${detail}, ${e.calories} kcal. logId ${formatLogId(date, saved.entry.workoutId)}` };
  },
};

const LIST_ONLY = "Calories and macros follow the servings for foods from a list";

/** A built-in or own food for `food` (id, then exact name), or null for a free-form entry. */
async function resolveFood(ctx: ToolContext, food: string) {
  if (findStandardFood(food)) return { kind: "standard" as const, foodId: food };
  const own = await ctx.deps.food.listOwnFoods(ctx.userId);
  if (own.some((f) => f.foodId === food)) return { kind: "own" as const, foodId: food };
  const n = normalizeWorkoutName(food);
  const std = STANDARD_FOODS.find((f) => normalizeWorkoutName(f.name) === n);
  if (std) return { kind: "standard" as const, foodId: std.id };
  const mine = own.find((f) => normalizeWorkoutName(f.name) === n);
  return mine ? { kind: "own" as const, foodId: mine.foodId } : null;
}

const macrosOf = (v: UpsertFoodInput) =>
  v.protein !== undefined ? { protein: v.protein, carbs: v.carbs!, fat: v.fat! } : undefined;

async function createFood(ctx: ToolContext, v: UpsertFoodInput): Promise<ToolResult> {
  const date = v.date!;
  const problem = writableDateProblem(date, ctx.today);
  if (problem) return fail(problem);
  const list = await resolveFood(ctx, v.food!);
  let input: EntryCreate;
  if (list) {
    if (v.calories !== undefined || v.protein !== undefined || v.name !== undefined || v.items !== undefined) return fail(LIST_ONLY);
    input = { kind: list.kind, meal: v.meal!, foodId: list.foodId, servings: v.servings ?? 1 };
  } else {
    if (v.calories === undefined && v.items === undefined) {
      return fail("calories or items: required for a food that is not in the built-in or the member's own foods");
    }
    if (v.servings !== undefined) return fail("servings: only for foods from a list; give the total calories instead");
    const macros = macrosOf(v);
    input = v.items
      ? { kind: "typed", meal: v.meal!, name: v.food!, calories: sumItems(v.items).calories, items: v.items }
      : { kind: "typed", meal: v.meal!, name: v.food!, calories: v.calories!, ...(macros ? { macros } : {}) };
  }
  const created = await createFoodEntry(ctx.userId, date, input, ctx.deps);
  if (!created.ok) return failWrite(created);
  const e = created.entry;
  const what = e.source === "typed" ? e.name : `${e.servings} × ${e.name}`;
  const head = `Logged ${what} (${e.calories} kcal) for ${e.meal} on ${date}. logId ${formatLogId(date, created.entryId)}`;
  return { text: withItemLines(head, e.items) };
}

async function updateFood(ctx: ToolContext, v: UpsertFoodInput): Promise<ToolResult> {
  const ref = parseLogId(v.logId!);
  if (!ref || !ENTRY_ID_PATTERN.test(ref.id)) return fail(NOT_FOUND);
  if (v.date !== undefined || v.food !== undefined) return fail("To update, give logId with the fields to change (not date or food)");
  const problem = writableDateProblem(ref.date, ctx.today);
  if (problem) return fail(problem);
  const existing = await ctx.deps.food.getEntry(ctx.userId, ref.date, ref.id);
  if (!existing) return fail(NOT_FOUND);
  const macros = macrosOf(v);
  if (v.items && existing.source !== "typed") return fail(LIST_ONLY);
  const itemsProblem = v.items ? itemsTotalProblem(v.items) : null;
  if (itemsProblem) return fail(`items: ${itemsProblem}`);
  const patch = EntryPatchSchema.parse({
    ...(v.meal !== undefined ? { meal: v.meal } : {}),
    ...(v.servings !== undefined ? { servings: v.servings } : {}),
    ...(v.name !== undefined ? { name: v.name } : {}),
    ...(v.items !== undefined
      ? { items: v.items }
      : { ...(v.calories !== undefined ? { calories: v.calories } : {}), ...(macros ? { macros } : {}) }),
  });
  const saved = await patchFoodEntry(ctx.userId, existing, patch, ctx.deps);
  if (!saved.ok) return failWrite(saved);
  const after = await ctx.deps.food.getEntry(ctx.userId, ref.date, ref.id);
  const head = `Updated ${after?.name ?? existing.name} on ${ref.date}: ${after?.calories ?? existing.calories} kcal. logId ${v.logId}`;
  return { text: withItemLines(head, after?.items) };
}

/** Feature 035: one line per food under the tool's reply, so the agent sees what it saved. */
function withItemLines(head: string, items: readonly FoodItem[] | undefined): string {
  return items?.length ? [head, ...items.map((it) => `- ${itemLine(it)}`)].join("\n") : head;
}

const upsertFoodLog: Tool = {
  name: "upsert_food_log",
  description:
    "Logs a food entry for the member, or updates one. Create: date, meal (breakfast, lunch, dinner, snacks, preworkout) and food: a built-in id (sf-...), the member's own food id, the exact name of either (then servings, default 1; calories follow the servings), or any other name for a free-form entry (then calories, and optionally protein, carbs and fat together; or better, items: one per food in the meal with its amount, calories and macros, and the entry's totals are their sum). Update: logId plus the fields to change (meal; servings for list foods; name, calories, macros or items for free-form). Photo meals are filled with submit_food_estimate instead. Only today and the 2 previous days.",
  shape: UpsertFoodShape,
  async run(args, ctx) {
    const parsed = UpsertFoodInputSchema.safeParse(stripUnknown(args, UpsertFoodShape));
    if (!parsed.success) return fail(describeIssues(parsed.error));
    return parsed.data.logId !== undefined ? updateFood(ctx, parsed.data) : createFood(ctx, parsed.data);
  },
};

export const writeTools: readonly Tool[] = [updateWorkoutCalories, upsertWorkoutLog, upsertFoodLog];
