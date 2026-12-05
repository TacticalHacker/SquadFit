import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { DateSchema, LeagueHistorySchema, LeagueResponseSchema, LeagueWeekResponseSchema, addDays, weekStart } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { loadClosedWeek, loadHistory, loadLeague, safeRefreshLeague, squadClock } from "../lib/league";
import { squadSettingsOf } from "../lib/profile-repo";

/**
 * GET /squad/league (feature 026, replaces GET /squad/boards): the live week (default), a closed week (`?week=`) or the
 * past weeks list (`?history=1`). Hidden members are dropped before ranking; nothing carries kg, body weight, calories
 * or targets. Logs nothing.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const me = await deps.profiles.get(caller.userId);
  if (!me) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  const q = event.queryStringParameters ?? {};

  if (q.history === "1") return ok(LeagueHistorySchema.parse(await loadHistory(caller.userId, deps)));

  if (q.week !== undefined) {
    const week = DateSchema.safeParse(q.week);
    if (!week.success || weekStart(week.data) !== week.data) return apiError(400, "VALIDATION_FAILED", "week must be a Monday (YYYY-MM-DD)");
    const clock = await squadClock(deps);
    if (week.data > addDays(clock.weekStart, -7)) return apiError(400, "VALIDATION_FAILED", "That week has not closed yet");
    return ok(LeagueWeekResponseSchema.parse(await loadClosedWeek(caller.userId, week.data, deps)));
  }

  // Your own week is rebuilt first, so your points, gap and rival path never trail your latest log.
  await safeRefreshLeague(caller.userId, deps);
  const league = await loadLeague(caller.userId, deps);
  return ok(
    LeagueResponseSchema.parse({
      viewer: {
        hidden: !squadSettingsOf(me).leaderboardVisible,
        nutritionPrompt: me.nutritionPromptSeen !== true,
        targetsPrompt: me.targetsConfirmedAt === undefined && me.targetsPromptDismissed !== true,
      },
      ...league,
    }),
  );
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
