"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";
import {
  AdminProgramActionSchema,
  AdminProgramResponseSchema,
  ProgramCardResponseSchema,
  ProgramInputSchema,
  ProgramMeRequestSchema,
  type ProgramCardResponse,
} from "@calci/shared";
import { ApiRequestError, apiFetch, UnauthorizedError } from "../api";

/** Squad programs (feature 027). The API decides everything (join window, targets, admin rules); these only forward. */

export type ProgramResult =
  | { ok: true; card?: ProgramCardResponse; programId?: string }
  | { ok: false; error: string; code?: string; fields?: Record<string, string> };

const GENERIC = "Couldn't save. Check your connection and try again.";
const ID_RE = /^pg-\d{8}-[a-z0-9]{6}$/;

async function call<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string; code?: string; fields?: Record<string, string> }> {
  try {
    return { ok: true, value: await fn() };
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/sign-in");
    if (err instanceof ApiRequestError) return { ok: false, error: err.message || GENERIC, ...(err.code ? { code: err.code } : {}), ...(err.fields ? { fields: err.fields } : {}) };
    return { ok: false, error: GENERIC };
  }
}

function invalid(issues: { path: PropertyKey[]; message: string }[]): ProgramResult {
  const fields: Record<string, string> = {};
  for (const i of issues) fields[i.path.map(String).join(".") || "_"] ??= i.message;
  return { ok: false, error: Object.values(fields)[0] ?? "Check the highlighted fields", fields };
}

/** Join (with a private goal), change goal, or leave. */
export async function programAction(input: unknown): Promise<ProgramResult> {
  const parsed = ProgramMeRequestSchema.safeParse(input);
  if (!parsed.success || !ID_RE.test(parsed.data.programId)) return parsed.success ? { ok: false, error: GENERIC } : invalid(parsed.error.issues);
  const r = await call(() => apiFetch("/me/program", { method: "PUT", body: parsed.data, schema: ProgramCardResponseSchema }));
  if (!r.ok) return r;
  refresh();
  return { ok: true, card: r.value };
}

export async function createProgram(input: unknown): Promise<ProgramResult> {
  const parsed = ProgramInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const r = await call(() => apiFetch("/admin/programs", { method: "POST", body: parsed.data, schema: AdminProgramResponseSchema }));
  if (!r.ok) return r;
  refresh();
  return { ok: true, programId: r.value.program.programId };
}

/** edit | publish | cancel | delete. */
export async function updateProgram(programId: string, input: unknown): Promise<ProgramResult> {
  if (!ID_RE.test(programId)) return { ok: false, error: GENERIC };
  const parsed = AdminProgramActionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ ...i, path: i.path[0] === "input" ? i.path.slice(1) : i.path })));
  const r = await call(() =>
    parsed.data.action === "delete"
      ? apiFetch(`/admin/programs/${programId}`, { method: "PUT", body: parsed.data, schema: z.unknown() }).then(() => null)
      : apiFetch(`/admin/programs/${programId}`, { method: "PUT", body: parsed.data, schema: AdminProgramResponseSchema }),
  );
  if (!r.ok) return r;
  refresh();
  return { ok: true, programId };
}
