import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { FAST_STALE_HOURS, MeTargetsInputSchema, type FastAction } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok, parseBody } from "../lib/http";
import { safeRefreshProtein } from "../lib/protein-events";
import { toOwnProfile } from "../lib/views";

/** A start may be edited back this far (the card asks "Start time?" past it) and a minute ahead (clock skew). */
const START_BACK_MS = FAST_STALE_HOURS * 3_600_000;
const SKEW_MS = 60_000;

/**
 * PUT /me/targets (feature 013): save and confirm the calorie and protein targets, or `{ dismiss: true }` to hide the
 * prompt. Also the fasting tracker (the Api stack is at its resource limit): `{ fasting }` saves its settings,
 * `{ fast: "start", at? }` / `{ fast: "end" }` record a manual override. Never logs targets, settings or times.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const parsed = parseBody(event.body, MeTargetsInputSchema);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;
  const now = deps.now();
  const nowIso = now.toISOString();

  if ("fast" in data) return fastAction(caller.userId, data, now, deps);

  const item =
    "dismiss" in data
      ? await deps.profiles.dismissTargetsPrompt(caller.userId, nowIso)
      : "fasting" in data
        ? await deps.profiles.setFastingSettings(caller.userId, data.fasting, nowIso)
        : await deps.profiles.setTargets(caller.userId, data, nowIso);
  if (!item) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  // Confirming can start (or a new target end) a protein streak.
  if ("dailyCalorieTarget" in data) await safeRefreshProtein(caller.userId, deps);
  return ok({ username: item.username, profile: await toOwnProfile(item, deps.avatars) });
}

async function fastAction(userId: string, data: FastAction, now: Date, deps: Deps) {
  const item = await deps.profiles.get(userId);
  if (!item) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  if (item.fastingEnabled !== true) return apiError(409, "FASTING_OFF", "Turn on the fasting tracker first");
  const nowIso = now.toISOString();
  let at = nowIso;
  if (data.fast === "start" && data.at) {
    const t = Date.parse(data.at);
    if (t > now.getTime() + SKEW_MS || t < now.getTime() - START_BACK_MS) {
      return apiError(400, "VALIDATION_FAILED", "Invalid start time", { at: "Pick a time in the last 24 hours" });
    }
    at = new Date(Math.min(t, now.getTime())).toISOString();
  }
  await deps.fasting.putEvent(userId, { kind: data.fast, at, setAt: nowIso });
  return ok({ username: item.username, profile: await toOwnProfile(item, deps.avatars) });
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
