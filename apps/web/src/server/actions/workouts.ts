"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CLASS_DEFAULT_MINUTES,
  CLASS_TYPES,
  ClassTypeSchema,
  CustomWorkoutInputSchema,
  EntryPutSchema,
  CustomWorkoutResponseSchema,
  DateSchema,
  DayViewSchema,
  MinutesSchema,
  type ClassType,
  type DayView,
  type Focus,
  type Intensity,
} from "@calci/shared";
import { z } from "zod";
import { ApiRequestError, apiFetch, UnauthorizedError } from "../api";
import type { ActionState } from "./state";

export type ChecklistResult = { ok: true; view: DayView } | { ok: false; error: string };

const GENERIC = "Couldn't save. Try again.";

async function run(fn: () => Promise<DayView>): Promise<ChecklistResult> {
  try {
    return { ok: true, view: await fn() };
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/sign-in");
    if (err instanceof ApiRequestError) {
      if (err.code === "PROFILE_REQUIRED") redirect("/setup");
      if (err.code === "DAY_LOCKED") return { ok: false, error: "This day can no longer be edited" };
      if (err.code === "DUPLICATE_NAME") return { ok: false, error: err.message };
      return { ok: false, error: err.fields?.minutes ?? err.fields?.intensity ?? GENERIC };
    }
    return { ok: false, error: GENERIC };
  }
}

const entryPath = (date: string, workoutId: string) =>
  `/workouts/entries/${date}/${encodeURIComponent(workoutId)}`;

function invalid(date: string, workoutId: string): ChecklistResult | null {
  return DateSchema.safeParse(date).success && /^(std|c)-[A-Za-z0-9-]+$/.test(workoutId)
    ? null
    : { ok: false, error: GENERIC };
}

export async function tickWorkout(date: string, workoutId: string): Promise<ChecklistResult> {
  return (
    invalid(date, workoutId) ??
    run(() => apiFetch(entryPath(date, workoutId), { method: "PUT", schema: DayViewSchema }))
  );
}

export async function untickWorkout(date: string, workoutId: string): Promise<ChecklistResult> {
  return (
    invalid(date, workoutId) ??
    run(() => apiFetch(entryPath(date, workoutId), { method: "DELETE", schema: DayViewSchema }))
  );
}

export async function setEntryMinutes(date: string, workoutId: string, minutes: number): Promise<ChecklistResult> {
  const bad = invalid(date, workoutId);
  if (bad) return bad;
  const m = MinutesSchema.safeParse(minutes);
  if (!m.success) return { ok: false, error: m.error.issues[0]?.message ?? GENERIC };
  return run(() =>
    apiFetch(entryPath(date, workoutId), { method: "PUT", body: { minutes: m.data }, schema: DayViewSchema }),
  );
}

// ---- classes (feature 041) ----

/** Intensity and focus (and minutes) of a logged class; calories are re-rated on the server. */
export async function setEntryClass(
  date: string,
  workoutId: string,
  fields: { minutes: number; intensity: Intensity; focus: Focus[] },
): Promise<ChecklistResult> {
  const bad = invalid(date, workoutId);
  if (bad) return bad;
  const body = EntryPutSchema.safeParse(fields);
  if (!body.success) return { ok: false, error: body.error.issues[0]?.message ?? GENERIC };
  return run(() => apiFetch(entryPath(date, workoutId), { method: "PUT", body: body.data, schema: DayViewSchema }));
}

/** Creates one of the member's own activities for a class type; the server works out its calories. */
async function createClass(classType: ClassType, name: string, defaultMinutes: number): Promise<string> {
  // defaultCalories is required by the shared schema; the server replaces it for classes (MET × body weight).
  const r = await apiFetch("/workouts/custom", {
    method: "POST",
    body: { name, defaultMinutes, defaultCalories: 1, classType },
    schema: CustomWorkoutResponseSchema,
  });
  return r.workout.workoutId;
}

/** A class chip on the Activities tab: adds the class to the member's activities and returns the day's view. */
export async function addClassActivity(date: string, classType: ClassType, name: string): Promise<ChecklistResult> {
  if (!DateSchema.safeParse(date).success || !ClassTypeSchema.safeParse(classType).success) return { ok: false, error: GENERIC };
  const result = await run(async () => {
    await createClass(classType, name, CLASS_DEFAULT_MINUTES);
    return apiFetch(`/workouts?date=${date}`, { schema: DayViewSchema });
  });
  if (result.ok) revalidatePath("/workouts", "layout");
  return result;
}

/** The voice sheet's Save: an own activity (or a new class), on a day in the edit window. */
export async function logSpokenActivity(input: {
  date: string;
  workoutId: string | null;
  newClass: { classType: ClassType; name: string } | null;
  minutes: number;
  intensity: Intensity | null;
  focus: Focus[];
}): Promise<ChecklistResult> {
  if (!DateSchema.safeParse(input.date).success) return { ok: false, error: GENERIC };
  if (input.newClass && !(CLASS_TYPES as readonly string[]).includes(input.newClass.classType)) return { ok: false, error: GENERIC };
  if (!input.newClass && (input.workoutId === null || invalid(input.date, input.workoutId))) return { ok: false, error: GENERIC };
  const body = EntryPutSchema.safeParse({
    minutes: input.minutes,
    ...(input.intensity ? { intensity: input.intensity, focus: input.focus } : {}),
  });
  if (!body.success) return { ok: false, error: body.error.issues[0]?.message ?? GENERIC };
  const result = await run(async () => {
    const id = input.newClass ? await createClass(input.newClass.classType, input.newClass.name, body.data.minutes ?? CLASS_DEFAULT_MINUTES) : input.workoutId!;
    return apiFetch(entryPath(input.date, id), { method: "PUT", body: body.data, schema: DayViewSchema });
  });
  if (result.ok && input.newClass) revalidatePath("/workouts", "layout");
  return result;
}

// ---- custom workouts (forms) ----

const str = (fd: FormData, key: string) => (typeof fd.get(key) === "string" ? (fd.get(key) as string) : "");
const num = (fd: FormData, key: string) => {
  const t = str(fd, key).trim();
  return t === "" ? Number.NaN : Number(t);
};

function parseForm(fd: FormData) {
  return CustomWorkoutInputSchema.safeParse({
    name: str(fd, "name"),
    defaultMinutes: num(fd, "defaultMinutes"),
    defaultCalories: num(fd, "defaultCalories"),
    ...(str(fd, "classType") ? { classType: str(fd, "classType") } : {}),
  });
}

function fieldErrors(error: z.ZodError): ActionState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
  return { fields };
}

async function formCall(fn: () => Promise<unknown>, okMessage: string): Promise<ActionState> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/sign-in");
    if (err instanceof ApiRequestError) {
      if (err.code === "PROFILE_REQUIRED") redirect("/setup");
      return { error: err.message, ...(err.fields ? { fields: err.fields } : {}) };
    }
    return { error: GENERIC };
  }
  revalidatePath("/workouts", "layout");
  return { message: okMessage };
}

export async function createCustomWorkout(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(formData);
  if (!parsed.success) return fieldErrors(parsed.error);
  return formCall(
    () => apiFetch("/workouts/custom", { method: "POST", body: parsed.data, schema: CustomWorkoutResponseSchema }),
    "Added",
  );
}

export async function updateCustomWorkout(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = str(formData, "workoutId");
  if (!/^c-[A-Za-z0-9-]+$/.test(id)) return { error: GENERIC };
  const parsed = parseForm(formData);
  if (!parsed.success) return fieldErrors(parsed.error);
  return formCall(
    () =>
      apiFetch(`/workouts/custom/${id}`, { method: "PUT", body: parsed.data, schema: CustomWorkoutResponseSchema }),
    "Saved",
  );
}

export async function removeCustomWorkout(workoutId: string): Promise<void> {
  if (!/^c-[A-Za-z0-9-]+$/.test(workoutId)) return;
  await formCall(
    () => apiFetch(`/workouts/custom/${workoutId}`, { method: "DELETE", schema: z.object({ ok: z.literal(true) }) }),
    "Removed",
  );
}
