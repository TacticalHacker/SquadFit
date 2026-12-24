import { CustomWorkoutInputSchema, MAX_CALORIES, classCalories, effectiveBodyWeight, isNameTaken, type CustomWorkoutInput } from "@calci/shared";
import type { Deps } from "./deps";
import { apiError, parseBody, type Parsed } from "./http";

/** Parse the body and check the name is free among standard + the caller's other active workouts (FR-020). */
export async function parseCustomInput(
  rawBody: string | undefined,
  userId: string,
  deps: Deps,
  selfId?: string,
): Promise<Parsed<CustomWorkoutInput>> {
  const parsed = parseBody(rawBody, CustomWorkoutInputSchema);
  if (!parsed.ok) return parsed;
  const existing = (await deps.workouts.listCustomWorkouts(userId))
    .filter((w) => w.workoutId !== selfId)
    .map((w) => w.name);
  if (isNameTaken(parsed.data.name, existing)) {
    return {
      ok: false,
      response: apiError(409, "DUPLICATE_NAME", "You already have a workout with that name", {
        name: "You already have a workout with that name",
      }),
    };
  }
  // Feature 041: a class's default calories come from its Moderate MET at the member's body weight, so the add button,
  // a tick and an intensity change all agree.
  if (parsed.data.classType) {
    const kg = effectiveBodyWeight((await deps.profiles.get(userId)) ?? {}).kg;
    const defaultCalories = Math.min(MAX_CALORIES, classCalories(parsed.data.classType, "moderate", kg, parsed.data.defaultMinutes));
    return { ok: true, data: { ...parsed.data, defaultCalories } };
  }
  return parsed;
}
