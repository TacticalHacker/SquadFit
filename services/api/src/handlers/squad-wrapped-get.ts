import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { SQUAD_ID, WRAPPED_2026, WrappedResponseSchema, isWrappedOpen, localDate, wrappedPeriod, type WrappedResponse } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";

/**
 * GET /squad/wrapped (feature 038): the year-end story, computed on read from squad stats and the caller's own
 * entries. Runners are the members visible on the leaderboard, so a hidden caller is not in their own race. Never logs
 * names, workout days, roasts or entries (FR-052).
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const now = deps.now();
  const [profiles, settings] = await Promise.all([deps.profiles.listCommunity(), deps.squad.getSquadSettings(SQUAD_ID)]);
  const me = profiles.find((p) => p.userId === caller.userId);
  if (!me) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");

  const open = isWrappedOpen(localDate(now, settings.timezone));
  // Admins may look outside the window. For anyone else the flag does nothing, so it isn't revealed.
  if (!open && !(caller.isAdmin && event.queryStringParameters?.preview === "1")) {
    return apiError(404, "NOT_OPEN", "Wrapped isn't open");
  }

  // Not `visibleTo`: that lets a hidden caller into their own view, and their date would move everyone's week 1.
  const visible = profiles.filter((p) => p.leaderboardVisible !== false);
  const stats = await deps.squad.batchGetStats([...new Set([...visible.map((p) => p.userId), me.userId])]);
  const period = wrappedPeriod(
    visible.map((p) => stats.get(p.userId)?.firstWorkoutDate ?? null),
    stats.get(me.userId)?.firstWorkoutDate ?? null,
  );
  const weeklyOf = (userId: string) => period.weeks.map((w) => stats.get(userId)?.weeks[w.start]?.days ?? 0);

  const body: WrappedResponse = {
    year: WRAPPED_2026.year,
    preview: !open,
    period,
    race: null,
    you: {
      inRace: false,
      hidden: me.leaderboardVisible === false,
      total: weeklyOf(me.userId).reduce((sum, days) => sum + days, 0),
      place: null,
    },
    roasts: [],
  };
  return ok(WrappedResponseSchema.parse(body));
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
