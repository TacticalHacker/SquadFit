import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { JumpConfirmSchema, PastLogsSchema, isGymId } from "@calci/shared";
import { z } from "zod";
import { answerPastLogs } from "../lib/past-logs";
import { getCaller } from "../lib/auth";
import { loadDayContext, resolveReadDate } from "../lib/day-context";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok, parseBody } from "../lib/http";
import { safeRefresh } from "../lib/squad-stats";

/**
 * PUT /workouts/gym/entries/{date}/{exerciseId}/confirm : "Looks right" on an unusual jump (feature 010, FR-016), or
 * the past-log equipment answer (feature 029; shares the route because the API stack is nearly full).
 * Allowed on any past day (it confirms, it does not edit the log), only for the caller's own entry.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const c = await loadDayContext(caller, deps);
  if (!c.ok) return c.response;
  const d = resolveReadDate(event.pathParameters?.date ?? "", c.ctx.today);
  if (!d.ok) return d.response;
  const exerciseId = event.pathParameters?.exerciseId ?? "";
  if (!isGymId(exerciseId)) return apiError(404, "NOT_FOUND", "Exercise not found");
  const body = parseBody(event.body, z.union([JumpConfirmSchema, PastLogsSchema]));
  if (!body.ok) return body.response;
  // Feature 029: the one-time "Was that…" answer (all of the caller's old logs of this exercise; the date is unused).
  if ("pastLogs" in body.data) {
    if ((await answerPastLogs(caller.userId, exerciseId, body.data.pastLogs, deps)) === 0) return apiError(404, "NOT_FOUND", "Nothing to answer");
    await safeRefresh(caller.userId, deps);
    return ok({ ok: true });
  }

  const result = await deps.workouts.confirmJump(caller.userId, d.date, exerciseId, body.data.updatedAt, deps.now().toISOString());
  if (result === "missing") return apiError(404, "NOT_FOUND", "Entry not found");
  if (result === "conflict") return apiError(409, "VALIDATION_FAILED", "This entry changed; refresh", { _: "This entry changed; refresh" });
  await safeRefresh(caller.userId, deps);
  return ok({ ok: true });
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
