import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { SQUAD_ID, SquadPulseSchema, isWrappedOpen, localDate, memberPulse, orderPulse, raidSplit, raidPace, raidStatus, raidTotal, type SquadPulse } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { listSquadRaids } from "../lib/raid-admin";
import { memberTodayKg, raidTodayFigures } from "../lib/raid-view";
import { streakOf, visibleTo } from "../lib/squad-view";
import { avatarUrl } from "../lib/views";
import { pulseLeague } from "../lib/league";
import { loadPulseProgram } from "../lib/program";
import { safeFastingMarker } from "../lib/fasting";

/**
 * GET /squad/pulse (feature 023): the Workouts squad strip in one request. Members visible to the caller (the caller
 * first), trained today / training now from their stats, and the live raid's pace. Save times only order the strip and
 * never leave the server (constitution VI 2.9.0). Never logs names, times or kg.
 */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  const now = deps.now();
  const [profiles, raids, settings] = await Promise.all([deps.profiles.listCommunity(), listSquadRaids(deps), deps.squad.getSquadSettings(SQUAD_ID)]);
  const me = profiles.find((p) => p.userId === caller.userId);
  if (!me) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");

  const members = profiles.filter((p) => visibleTo(p, caller.userId));
  // Opt-in fasting marker: only members with the tracker and "Show squad I'm fasting today" on are read at all.
  const [stats, fasting] = await Promise.all([
    deps.squad.batchGetStats(members.map((p) => p.userId)),
    Promise.all(members.map(async (p) => [p.userId, await safeFastingMarker(p, deps)] as const)).then((rows) => new Map(rows)),
  ]);
  const rows = orderPulse(
    members.map((p) => ({
      profile: p,
      isYou: p.userId === caller.userId,
      displayName: p.displayName,
      ...memberPulse({ timezone: p.timezone, showTrainingNow: p.showTrainingNow === true }, stats.get(p.userId) ?? null, now),
    })),
  );
  const mine = rows.find((r) => r.isYou)!;

  const live = raids.find((r) => raidStatus(r, now) === "live") ?? null;
  let raid: SquadPulse["raid"] = null;
  if (live) {
    const contributions = await deps.raids.listContributions(live.raidId);
    const t = raidTodayFigures(live, contributions, now, settings.timezone);
    let split: NonNullable<SquadPulse["raid"]>["split"] = null;
    if (live.showContributors) {
      const byId = new Map(profiles.map((p) => [p.userId, p]));
      const { members: segs, othersKg } = raidSplit(contributions, live, (id) => {
        const p = byId.get(id);
        return p !== undefined && visibleTo(p, caller.userId);
      });
      const segments = await Promise.all(
        segs.map(async ({ contribution: c, kg }) => {
          const p = byId.get(c.userId)!;
          return { userId: p.userId, displayName: p.displayName, avatarUrl: await avatarUrl(p, deps.avatars), kg, sessions: c.sessions, isYou: p.userId === caller.userId, todayKg: memberTodayKg(c, live, t.today) };
        }),
      );
      split = { segments, othersKg };
    }
    raid = {
      raidId: live.raidId,
      name: live.name,
      targetKg: live.targetKg,
      totalKg: raidTotal(contributions.map((c) => c.rawKg), live),
      todayKg: t.todayKg,
      targetTodayKg: t.targetKg,
      todayDone: t.done,
      daysLeft: t.daysLeft,
      pace: raidPace(live, now),
      split,
    };
  }

  const body: SquadPulse = {
    members: await Promise.all(
      rows.map(async (r) => ({
        userId: r.profile.userId,
        displayName: r.profile.displayName,
        avatarUrl: await avatarUrl(r.profile, deps.avatars),
        isYou: r.isYou,
        trainedToday: r.trainedToday,
        trainingNow: r.trainingNow,
        streakDays: streakOf(r.profile, stats.get(r.profile.userId) ?? null, localDate(now, r.profile.timezone)).currentDays,
        fastingToday: fasting.get(r.profile.userId) === true,
      })),
    ),
    you: {
      askTrainingNow: mine.trainedToday && me.showTrainingNow !== true && me.trainingPromptAnswered !== true,
      showTrainingNow: me.showTrainingNow === true,
      streak: streakOf(me, stats.get(me.userId) ?? null, localDate(now, me.timezone)),
    },
    raid,
    league: await pulseLeague(me, profiles, deps),
    program: await loadPulseProgram(me, deps),
    // Ignores the admin preview: the entry points open for everyone at once.
    wrappedOpen: isWrappedOpen(localDate(now, settings.timezone), deps.wrappedOpensOn),
  };
  return ok(SquadPulseSchema.parse(body));
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
