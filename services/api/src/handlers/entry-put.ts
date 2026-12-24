import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { EntryPutSchema, caloriesFor, classRate, effectiveBodyWeight, isGymId, type ClassType, type Focus, type Intensity } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { loadDayContext, resolveWriteDate } from "../lib/day-context";
import { loadDayView } from "../lib/day-view-loader";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok, parseBody } from "../lib/http";
import { safeRefresh } from "../lib/squad-stats";

/** PUT /workouts/entries/{date}/{workoutId} : tick, or change the minutes of, one workout on one day. Idempotent. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const c = await loadDayContext(caller, deps);
  if (!c.ok) return c.response;
  const d = resolveWriteDate(event.pathParameters?.date, c.ctx.today);
  if (!d.ok) return d.response;
  const workoutId = event.pathParameters?.workoutId ?? "";
  // Gym entries are changed only through /workouts/gym so their minutes always follow their sets (research R2).
  if (isGymId(workoutId)) return apiError(404, "NOT_FOUND", "Workout not found");

  let minutes: number | undefined;
  let intensity: Intensity | undefined;
  let focus: Focus[] | undefined;
  if (event.body) {
    const body = parseBody(event.body, EntryPutSchema);
    if (!body.ok) return body.response;
    minutes = body.data.minutes;
    intensity = body.data.intensity;
    focus = body.data.focus;
  }
  const classFields = intensity !== undefined || focus !== undefined;

  const nowIso = deps.now().toISOString();
  const userId = caller.userId;
  // An existing entry can always be edited, even if its custom workout was removed since (FR-021).
  const existing = await deps.workouts.getEntry(userId, d.date, workoutId);
  // Feature 041: the class rate is MET × the member's body weight, read only when a class is involved.
  const rateFor = async (classType: ClassType, level: Intensity) =>
    classRate(classType, level, effectiveBodyWeight((await deps.profiles.get(userId)) ?? {}).kg);

  if (existing && classFields) {
    // Intensity and focus belong to classes only; the class type is read from the activity (kept after removal).
    const classType = (await deps.workouts.getCustomWorkout(userId, workoutId))?.classType;
    if (!classType) return notAClass();
    const level = intensity ?? existing.intensity ?? "moderate";
    const m = minutes ?? existing.minutes;
    const rate = await rateFor(classType, level);
    await deps.workouts.updateEntryClass(
      userId,
      d.date,
      workoutId,
      { minutes: m, calories: caloriesFor(rate.rateMinutes, rate.rateCalories, m), ...rate, intensity: level, focus: focus ?? existing.focus ?? [] },
      nowIso,
    );
  } else if (existing) {
    if (minutes !== undefined) {
      const calories = caloriesFor(existing.rateMinutes, existing.rateCalories, minutes);
      await deps.workouts.updateEntryMinutes(userId, d.date, workoutId, minutes, calories, nowIso);
    }
  } else {
    // New entries come only from the caller's active own workouts (feature 007 removed the built-in list).
    const def = await deps.workouts.getCustomWorkout(userId, workoutId);
    if (!def || def.removedAt) {
      return apiError(404, "NOT_FOUND", "Workout not found");
    }
    if (classFields && !def.classType) return notAClass();
    const m = minutes ?? def.defaultMinutes;
    // A class is logged as Moderate unless the member said otherwise (feature 041).
    const level = def.classType ? (intensity ?? "moderate") : undefined;
    const rate = def.classType && level
      ? await rateFor(def.classType, level)
      : { rateMinutes: def.defaultMinutes, rateCalories: def.defaultCalories };
    const calories = caloriesFor(rate.rateMinutes, rate.rateCalories, m);
    const created = await deps.workouts.putEntryIfAbsent(userId, {
      date: d.date,
      workoutId,
      name: def.name,
      ...rate,
      minutes: m,
      calories,
      ...(level ? { intensity: level } : {}),
      ...(focus?.length ? { focus } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    // Lost a race with another device: apply the requested values to the entry that won.
    if (!created && level) {
      await deps.workouts.updateEntryClass(userId, d.date, workoutId, { minutes: m, calories, ...rate, intensity: level, focus: focus ?? [] }, nowIso);
    } else if (!created && minutes !== undefined) {
      await deps.workouts.updateEntryMinutes(userId, d.date, workoutId, m, calories, nowIso);
    }
    // A new entry can make that day a workout day (feature 010); minute changes alone never do.
    await safeRefresh(userId, deps);
  }
  return ok(await loadDayView(userId, c.ctx, d.date, deps));
}

function notAClass() {
  return apiError(400, "VALIDATION_FAILED", "Intensity and focus are for classes", { intensity: "Intensity and focus are for classes" });
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
