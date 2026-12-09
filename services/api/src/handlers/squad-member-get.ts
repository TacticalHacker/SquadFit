import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { DEFAULT_LIFT_IDS, liftList, variantFields, variantOf, clubsOf, weekVolumes, MemberProfileSchema, STEPS_CHART_DAYS, addDays, dateRange, heatmapCells, localDate, streakFigures, HEATMAP_WEEKS, weekStart } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { resolveMember, stepsShared, stepsVisibleTo } from "../lib/member-access";
import { squadSettingsOf, stepSettingsOf } from "../lib/profile-repo";
import { squadMember } from "../lib/squad-view";
import { memberLeague } from "../lib/league";
import { memberProgram } from "../lib/program";

/** GET /squad/members/{memberId} : header, PR board and heatmap of a visible member (feature 011). Nothing is logged. */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  if (!(await deps.profiles.get(caller.userId))) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");
  const access = await resolveMember(caller.userId, event.pathParameters?.memberId, deps);
  if (!access.ok) return access.response;

  const { profile } = access;
  const today = localDate(deps.now(), profile.timezone);
  const from = addDays(weekStart(today), -7 * (HEATMAP_WEEKS - 1));
  const [stats, entries, stickers, league] = await Promise.all([
    deps.squad.getStats(profile.userId),
    deps.workouts.listEntriesInRange(profile.userId, from, today),
    deps.raids.listStickers(profile.userId),
    memberLeague(profile.userId, deps),
  ]);
  const target = squadSettingsOf(profile).weeklyTarget;
  const streak = streakFigures(stats?.weeks ?? {}, today, target);

  const order = (id: string) => {
    const i = (DEFAULT_LIFT_IDS as readonly string[]).indexOf(id);
    return i === -1 ? DEFAULT_LIFT_IDS.length : i;
  };
  const prs = liftList(stats)
    .filter((l) => (l.exerciseId.startsWith("gx-") || order(l.exerciseId) < DEFAULT_LIFT_IDS.length) && (l.best || l.bestE1rm))
    .sort((a, b) => order(a.exerciseId) - order(b.exerciseId) || a.exerciseId.localeCompare(b.exerciseId) || (variantOf(a) ?? "").localeCompare(variantOf(b) ?? ""))
    .map((l) => ({
      exerciseId: l.exerciseId,
      ...variantFields(l),
      exerciseName: l.name,
      best: l.best ? { weightKg: l.best.weightKg, reps: l.best.reps, e1rm: l.best.e1rm, date: l.best.date } : null,
      bestE1rm: l.bestE1rm ? { weightKg: l.bestE1rm.weightKg, reps: l.bestE1rm.reps, e1rm: l.bestE1rm.e1rm, date: l.bestE1rm.date } : null,
    }));

  // Feature 012: 30 days of steps through the steps gate; active kcal and distance appear only here (constitution VI).
  let steps: object | undefined;
  if (stepsVisibleTo(profile, caller.userId)) {
    const chartFrom = addDays(today, -(STEPS_CHART_DAYS - 1));
    const synced = new Map((await deps.activity.listRange(profile.userId, chartFrom, today)).map((d) => [d.date, d]));
    steps = {
      goal: stepSettingsOf(profile).dailyStepGoal,
      shared: stepsShared(profile),
      days: dateRange(chartFrom, today).map((date) => {
        const d = synced.get(date);
        return { date, steps: d?.steps ?? null, activeKcal: d?.activeKcal ?? null, distanceKm: d?.distanceKm ?? null };
      }),
    };
  }

  return ok(
    MemberProfileSchema.parse({
      member: await squadMember(profile, caller.userId, deps.avatars),
      memberSince: localDate(new Date(profile.createdAt), profile.timezone),
      streak,
      weeklyTarget: target,
      week: { days: streak.weekDays, target },
      prs,
      heatmap: { cells: heatmapCells(entries, today, { withKcal: access.level !== "off" }) },
      nutritionLevel: access.level,
      isYou: access.isYou,
      badges: clubsOf(stats),
      raidsCleared: stickers.length,
      // Feature 026: weekly crowns and this month's titles (none while hidden: resolveMember already refused others).
      crowns: league.crowns,
      titles: league.titles,
      ...(await memberProgram(profile.userId, deps)),
      weightLifted: weekVolumes(entries, today),
      ...(steps ? { steps } : {}),
    }),
  );
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) => handle(event, getDeps());
