"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FastActionSchema, FastingSettingsInputSchema, MeResponseSchema, type FastAction } from "@calci/shared";
import { ApiRequestError, apiFetch, UnauthorizedError } from "../api";
import type { ActionState } from "./state";

const GENERIC = "Couldn't save. Try again.";

/** Fasting tracker settings (Settings → Fasting). Saved through PUT /me/targets `{ fasting }`. */
export async function saveFastingSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const daily = Number(formData.get("dailyHours"));
  const opens = typeof formData.get("windowOpensAt") === "string" ? (formData.get("windowOpensAt") as string).trim() : "";
  const parsed = FastingSettingsInputSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    plan: formData.get("plan"),
    ...(Number.isInteger(daily) && daily > 0 ? { dailyHours: daily } : {}),
    windowOpensAt: opens === "" ? null : opens,
    showToSquad: formData.get("showToSquad") === "on",
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
    return { fields, error: Object.values(fields)[0] ?? GENERIC };
  }
  try {
    await apiFetch("/me/targets", { method: "PUT", body: { fasting: parsed.data }, schema: MeResponseSchema });
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/sign-in");
    if (err instanceof ApiRequestError) return { error: err.message };
    throw err;
  }
  revalidatePath("/", "layout");
  return { message: "Saved" };
}

/** Start a fast now (or at an earlier `at`, to edit the start) or end it now. */
export async function fastNow(input: FastAction): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = FastActionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: GENERIC };
  try {
    await apiFetch("/me/targets", { method: "PUT", body: parsed.data, schema: MeResponseSchema });
    return { ok: true };
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/sign-in");
    if (err instanceof ApiRequestError) {
      const first = err.fields ? Object.values(err.fields)[0] : undefined;
      return { ok: false, error: first ?? err.message };
    }
    return { ok: false, error: GENERIC };
  }
}
