import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { SQUAD_ID, SquadFeedSchema, type SquadFeedItem } from "@calci/shared";
import { getCaller } from "../lib/auth";
import { getDeps, type Deps } from "../lib/deps";
import { apiError, ok } from "../lib/http";
import { feedId, type FeedItem } from "../lib/squad-repo";
import { sharedLevel, stepsShared } from "../lib/member-access";
import { reactionsView } from "../lib/member-view";
import { feedWorkout } from "../lib/share-summary";
import { squadMember, visibleTo } from "../lib/squad-view";
import { squadSettingsOf, type ProfileItem } from "../lib/profile-repo";

const isListed = (p: ProfileItem) => squadSettingsOf(p).leaderboardVisible;
import { handle as reactors } from "./squad-reactors-get";

const PAGE = 50;

/** GET /squad/feed?limit=5|20 : the newest events of visible members, newest first (feature 010, FR-027; 013; 026 session and league cards). */
export async function handle(event: APIGatewayProxyEventV2WithJWTAuthorizer, deps: Deps) {
  const caller = getCaller(event);
  if (!(await deps.profiles.get(caller.userId))) return apiError(409, "PROFILE_REQUIRED", "Complete your profile first");

  const SHOWN = event.queryStringParameters?.limit === "5" ? 5 : 20;
  const byId = new Map((await deps.profiles.listCommunity()).map((p) => [p.userId, p]));
  const picked: FeedItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await deps.squad.listSquadFeed(SQUAD_ID, PAGE, startKey);
    for (const item of page.items) {
      const author = byId.get(item.userId);
      if (!author || !visibleTo(author, caller.userId)) continue;
      // Feature 026: PRs live inside the session card (every listed workout day); old PR cards are not shown.
      if (item.kind === "pr") continue;
      // A "passed" card names a second member: drop it when that member is hidden from the viewer.
      if (item.kind === "league_pass") {
        const passed = byId.get(item.payload.passedId as string);
        if (!passed || !visibleTo(passed, caller.userId) || !isListed(author) || !isListed(passed)) continue;
      }
      if ((item.kind === "league_champion" || item.kind === "title") && !isListed(author)) continue;
      // Feature 027: program moments are never shown for a member hidden from the leaderboard (constitution VI 2.11.0).
      if (item.kind.startsWith("program_") && !isListed(author)) continue;
      if (item.kind === "protein_streak" && sharedLevel(author) === "off") continue;
      if (item.kind === "step_streak" && !stepsShared(author)) continue;
      picked.push(item);
    }
    startKey = picked.length < SHOWN ? page.lastKey : undefined;
  } while (startKey);

  // Feature 026: newest day first, then newest within a day (items listed late used to sort by when they were listed).
  // Whole pages are read before cutting, so an item listed late can't push a newer one out.
  picked.sort((a, b) => b.eventDate.localeCompare(a.eventDate) || (b.postedAt ?? b.createdAt).localeCompare(a.postedAt ?? a.createdAt));
  picked.splice(SHOWN);
  const mine = await deps.squad.myReactions(caller.userId, picked);
  const posters = [...new Set(picked.filter((f) => f.kind === "workout_day").map((f) => f.userId))];
  const stats = posters.length ? await deps.squad.batchGetStats(posters) : new Map();
  const items: SquadFeedItem[] = await Promise.all(
    picked.map(async (f) => {
      const p = f.payload;
      return {
        id: feedId(f.userId, f.eventId),
        member: await squadMember(byId.get(f.userId)!, caller.userId, deps.avatars),
        kind: f.kind as SquadFeedItem["kind"],
        date: f.eventDate,
        pr:
          f.kind === "pr"
            ? {
                exerciseName: p.exerciseName as string,
                weightKg: p.weightKg as number,
                reps: p.reps as number,
                e1rm: (p.e1rm as number | null) ?? null,
                gainKg: (p.gainKg as number | null | undefined) ?? null,
                type: (p.type as "weight" | "reps" | "e1rm" | null | undefined) ?? null,
                gainReps: (p.gainReps as number | null | undefined) ?? null,
              }
            : null,
        week: f.kind === "streak_week" ? (p.week as number) : null,
        club: f.kind === "badge" ? (p.club as SquadFeedItem["club"]) : null,
        workout: f.kind === "workout_day" ? await feedWorkout(byId.get(f.userId)!, f, stats.get(f.userId) ?? null, deps) : null,
        league:
          f.kind === "league_pass" || f.kind === "league_champion"
            ? {
                passed: f.kind === "league_pass" ? await squadMember(byId.get(p.passedId as string)!, caller.userId, deps.avatars) : null,
                rank: (p.rank as number | null | undefined) ?? null,
                weekStart: (p.weekStart as string | undefined) ?? null,
                points: (p.points as number | undefined) ?? null,
              }
            : null,
        title: f.kind === "title" ? { title: p.title as string, month: p.month as string, value: p.value as number } : null,
        program: f.kind.startsWith("program_") ? { programId: p.programId as string, name: p.name as string, days: (p.days as number | undefined) ?? null } : null,
        reactions: reactionsView(f.reactions, mine, f.userId, f.eventId),
        canReact: f.userId !== caller.userId,
        createdAt: f.postedAt ?? f.createdAt,
      };
    }),
  );
  return ok(SquadFeedSchema.parse({ items }));
}

/** Feature 022: this function also serves "who reacted" (the Api stack is near the 500-resource limit). */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = (event) =>
  event.routeKey === "GET /squad/feed/{id}/reactions" ? reactors(event, getDeps()) : handle(event, getDeps());
