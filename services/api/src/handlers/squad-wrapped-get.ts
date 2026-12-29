import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { SQUAD_ID, WRAPPED_2026, WrappedResponseSchema, buildRace, isWrappedOpen, localDate, pickRoasts, roastFacts, wrappedPeriod, type WrappedResponse } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { consoleLineLogger, type LineLogger } from "../lib/lab-reports";
import { squadSettingsOf } from "../lib/profile-repo";
import { avatarUrl } from "../lib/views";
import { WrappedExtrasBuilder } from "../lib/wrapped-extras";

const TAG = "[squad-wrapped]";

/**
 * GET /squad/wrapped (feature 038): the year-end story, computed on read from squad stats and the caller's own
 * entries. Runners are the members visible on the leaderboard, so a hidden caller is not in their own race.
 *
 * Feature 046 adds the squad opener, closest rivalry, squad roles, the logbook, the caller's own chapter and the next raid
 * (`WrappedExtrasBuilder`): runners only, no member's kg, and the chapter is the caller's alone.
 *
 * Log lines start with `[squad-wrapped]` and wrap every dynamic value in [ ]: counts, the outcome and timings only.
 * Never names, user ids, workout days, roasts or entries (FR-052).
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps, log: LineLogger = consoleLineLogger) {
  const started = Date.now();
  try {
    return await serve(event, deps, log, started);
  } catch (err) {
    log.error(`${TAG} failed with [${err instanceof Error ? err.name : "unknown"}] in [${Date.now() - started}]ms`);
    throw err;
  }
}

async function serve(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps, log: LineLogger, started: number) {
  const caller = getCaller(event);
  const now = deps.now();
  const [profiles, settings] = await Promise.all([deps.profiles.listCommunity(), deps.squad.getSquadSettings(SQUAD_ID)]);
  const me = profiles.find((p) => p.userId === caller.userId);
  if (!me) {
    log.info(`${TAG} refused [no-profile] in [${Date.now() - started}]ms`);
    return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  }

  const open = isWrappedOpen(localDate(now, settings.timezone), deps.wrappedOpensOn);
  // Admins may look outside the window. For anyone else the flag does nothing, so it isn't revealed.
  if (!open && !(caller.isAdmin && event.queryStringParameters?.preview === "1")) {
    log.info(`${TAG} refused [not-open] in [${Date.now() - started}]ms`);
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
  const sum = (days: number[]) => days.reduce((total, n) => total + n, 0);

  // Runners: visible members with a workout day in the period. Their places and totals are the server's (V).
  const byId = new Map(visible.map((p) => [p.userId, p]));
  const race = buildRace(
    visible
      .map((p) => ({ userId: p.userId, name: p.displayName, weekly: weeklyOf(p.userId) }))
      .filter((r) => sum(r.weekly) > 0),
  );
  const mine = race.runners.find((r) => r.userId === me.userId);
  // Only what FR-051 allows for other members: never timezone, username, calories, body weight, kg or volume.
  const runners = await Promise.all(
    race.runners.map(async (r) => {
      const p = byId.get(r.userId)!;
      return {
        userId: p.userId,
        displayName: p.displayName,
        avatarUrl: await avatarUrl(p, deps.avatars),
        isYou: p.userId === me.userId,
        weekly: [...r.weekly],
        place: r.place,
        total: r.total,
      };
    }),
  );

  const total = sum(weeklyOf(me.userId));
  // Roasts are about the caller only, from their own partition.
  let roasts: WrappedResponse["roasts"] = [];
  const trained = total >= 1 && period.weeks.length > 0;
  const entries = trained ? await deps.workouts.listEntriesInRange(me.userId, period.start, period.end) : [];
  if (trained) roasts = pickRoasts(roastFacts({ entries, timezone: me.timezone, today: localDate(now, me.timezone), weeks: period.weeks }));

  const profileOf = new Map(profiles.map((p) => [p.userId, p]));
  const extras = await new WrappedExtrasBuilder(deps.raids, deps.workouts).build({
    period,
    race,
    stats,
    weeklyTargetOf: (userId) => squadSettingsOf(profileOf.get(userId) ?? {}).weeklyTarget,
    callerId: me.userId,
    callerEntries: entries,
    callerTrained: trained,
    isAdmin: caller.isAdmin,
    now,
    squadId: SQUAD_ID,
  });

  const body: WrappedResponse = {
    year: WRAPPED_2026.year,
    preview: !open,
    period,
    race: runners.length >= 2 ? { runners, leadChanges: race.leadChanges } : null,
    you: {
      inRace: mine !== undefined,
      hidden: me.leaderboardVisible === false,
      total,
      place: mine?.place ?? null,
    },
    roasts,
    ...extras,
  };
  const parsed = WrappedResponseSchema.parse(body);
  log.info(
    `${TAG} served [${open ? "open" : "preview"}] with [${runners.length}] runners, [${period.weeks.length}] weeks, [${roasts.length}] roasts, [${extras.roles?.length ?? 0}] roles, in race [${mine !== undefined}] in [${Date.now() - started}]ms`,
  );
  return ok(parsed);
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
