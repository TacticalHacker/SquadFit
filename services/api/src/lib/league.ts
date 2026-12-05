import {
  EDIT_WINDOW_DAYS,
  NO_LEAGUE_BADGES,
  SQUAD_ID,
  TITLE_IDS,
  addDays,
  breakdownOf,
  leagueClock,
  liftJump,
  localDate,
  monthCounts,
  monthEnd,
  monthWeekStarts,
  previousMonth,
  proteinByDay,
  rankLeague,
  rivalPath,
  scoreWeek,
  streakFigures,
  titleStandings,
  weekFactsFor,
  weekStart,
  type LeagueBadges,
  type LeagueClock,
  type LeagueResponse,
  type LeagueSave,
  type PulseLeague,
  type SquadStats,
  type TitleId,
  type WeekFacts,
} from "@calci/shared";
import type { Deps } from "./deps";
import type { FrozenWeek, LeagueWeekItem, TitleAwards } from "./league-repo";
import { sharedLevel, stepsShared } from "./member-access";
import { squadSettingsOf, type ProfileItem } from "./profile-repo";
import { NO_REACTIONS } from "./squad-repo";
import { squadMember, visibleTo } from "./squad-view";

/**
 * Feature 026 (weekly squad league), research R1–R13. Points are rebuilt after every write that can change them and
 * read back with one gsi query per week. Freezes and title awards happen lazily from the clock (no scheduler).
 * Never log points, ranks, names or breakdowns (constitution VI).
 */

export type LeagueDeps = Pick<Deps, "profiles" | "workouts" | "squad" | "activity" | "food" | "league" | "now">;

const LEAGUE_FIRST_MONTH = "2026-12";
const isListed = (p: ProfileItem) => squadSettingsOf(p).leaderboardVisible;

export async function squadClock(deps: Pick<Deps, "squad" | "now">): Promise<LeagueClock> {
  const settings = await deps.squad.getSquadSettings(SQUAD_ID);
  return leagueClock(deps.now(), settings.timezone);
}

/** The protein target that may earn points: confirmed, and nutrition shared (FR-006). */
const proteinTargetFor = (p: ProfileItem) =>
  p.targetsConfirmedAt !== undefined && sharedLevel(p) !== "off" && p.dailyProteinTarget !== undefined ? p.dailyProteinTarget : undefined;

const sameFacts = (a: WeekFacts, b: WeekFacts) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Rebuild the member's league items for the weeks touching their edit window (research R2). Returns the caller's own
 * change in the live week (for the toast), or null when nothing changed there.
 */
export async function refreshLeague(userId: string, deps: LeagueDeps): Promise<LeagueSave | null> {
  const profile = await deps.profiles.get(userId);
  if (!profile) return null;
  const now = deps.now();
  const nowIso = now.toISOString();
  const clock = await squadClock(deps);
  const today = localDate(now, profile.timezone);
  const weeks = [...new Set([weekStart(addDays(today, -EDIT_WINDOW_DAYS)), weekStart(today)])].sort();
  const from = weeks[0]!;
  const to = addDays(weeks.at(-1)!, 6);
  const target = squadSettingsOf(profile).weeklyTarget;
  const proteinTarget = proteinTargetFor(profile);
  const [entries, stats, activity, food] = await Promise.all([
    deps.workouts.listEntriesInRange(userId, from, to),
    deps.squad.getStats(userId),
    stepsShared(profile) ? deps.activity.listRange(userId, from, to) : Promise.resolve(null),
    proteinTarget !== undefined ? deps.food.listEntriesInRange(userId, from, to) : Promise.resolve(null),
  ]);
  const steps = activity ? new Map(activity.map((a) => [a.date, a.steps] as const)) : null;
  const protein = food && proteinTarget !== undefined ? { byDay: proteinByDay(food), target: proteinTarget } : null;

  let result: LeagueSave | null = null;
  for (const ws of weeks) {
    const weekTarget = ws < weekStart(today) ? (stats?.weeks[ws]?.target ?? target) : target;
    const facts = weekFactsFor({ weekStart: ws, target: weekTarget, entries, stats, steps, protein });
    const points = scoreWeek(facts).total;
    const prev = await deps.league.getWeek(userId, ws);
    if (!prev && points === 0) continue;
    if (prev && prev.points === points && sameFacts(prev.facts, facts)) continue;
    const prevPoints = prev?.points ?? 0;
    const changed = prevPoints !== points;
    const closed = prev?.closed ?? (ws < clock.weekStart ? { points: prevPoints, reachedAt: prev?.reachedAt ?? nowIso } : undefined);
    const item: LeagueWeekItem = {
      userId,
      weekStart: ws,
      facts,
      points,
      reachedAt: changed || !prev ? nowIso : prev.reachedAt,
      dayStart: prev?.dayStart?.date === clock.today ? prev.dayStart : { date: clock.today, points: prevPoints, reachedAt: prev?.reachedAt ?? nowIso },
      ...(closed ? { closed } : {}),
      updatedAt: nowIso,
    };
    await deps.league.putWeek(item, SQUAD_ID);
    if (ws === clock.weekStart && changed) result = await afterChange(profile, item, prevPoints, clock, deps);
  }
  return result;
}

/** The caller's rank change, and the "passed" feed card (at most one per member per squad day, FR-026). */
async function afterChange(profile: ProfileItem, item: LeagueWeekItem, prevPoints: number, clock: LeagueClock, deps: LeagueDeps): Promise<LeagueSave> {
  const [items, profiles] = await Promise.all([deps.league.listWeek(SQUAD_ID, item.weekStart), deps.profiles.listCommunity()]);
  const listed = new Set(profiles.filter(isListed).map((p) => p.userId));
  const others = items.filter((i) => i.userId !== item.userId && listed.has(i.userId) && i.points > 0);
  const rankAt = (pts: number) => (pts > 0 ? 1 + others.filter((o) => o.points > pts).length : null);
  const before = rankAt(prevPoints);
  const after = rankAt(item.points);
  const meListed = isListed(profile);
  if (meListed && item.points > prevPoints) {
    const passed = others.filter((o) => o.points >= prevPoints && o.points < item.points).sort((a, b) => b.points - a.points)[0];
    if (passed) {
      await deps.squad.putFeed(
        {
          userId: item.userId,
          squadId: SQUAD_ID,
          eventId: `lgpass#${clock.today}`,
          kind: "league_pass",
          eventDate: clock.today,
          payload: { passedId: passed.userId, rank: after, weekStart: item.weekStart },
          reactions: { ...NO_REACTIONS },
          createdAt: item.updatedAt,
        },
        { ifAbsent: true },
      );
    }
  }
  return { added: item.points - prevPoints, rank: meListed ? after : null, rankChanged: meListed && before !== after };
}

/** Never throws: the write already succeeded and the next write repairs the league. Logs only the error name. */
export async function safeRefreshLeague(userId: string, deps: LeagueDeps): Promise<LeagueSave | null> {
  try {
    return await refreshLeague(userId, deps);
  } catch (err) {
    console.error("league refresh failed", err instanceof Error ? err.name : "unknown");
    return null;
  }
}

// ---------------------------------------------------------------- freeze (research R3)

const valueAtClose = (i: LeagueWeekItem) => i.closed ?? { points: i.points, reachedAt: i.reachedAt };

/** Last week's frozen record, written on first need after the close (members listed now; champion card once). */
export async function ensureWeekFrozen(deps: Pick<Deps, "league" | "profiles" | "squad" | "now">, clock: LeagueClock, profiles?: ProfileItem[]): Promise<FrozenWeek> {
  const ws = addDays(clock.weekStart, -7);
  const have = await deps.league.getFrozen(SQUAD_ID, ws);
  if (have) return have;
  const [items, community] = await Promise.all([deps.league.listWeek(SQUAD_ID, ws), profiles ? Promise.resolve(profiles) : deps.profiles.listCommunity()]);
  const listed = new Set(community.filter(isListed).map((p) => p.userId));
  const { ranked } = rankLeague(
    items.filter((i) => listed.has(i.userId)).map((i) => ({ userId: i.userId, ...valueAtClose(i), startPoints: 0 })),
    false,
  );
  const nowIso = deps.now().toISOString();
  const week: FrozenWeek = { weekStart: ws, rows: ranked.map((r) => ({ userId: r.userId, rank: r.rank, points: r.points })), championId: ranked[0]?.userId ?? null, frozenAt: nowIso };
  if ((await deps.league.putFrozenIfAbsent(SQUAD_ID, week)) && week.championId) {
    await deps.squad.putFeed(
      {
        userId: week.championId,
        squadId: SQUAD_ID,
        eventId: `lgchamp#${ws}`,
        kind: "league_champion",
        eventDate: clock.weekStart,
        payload: { weekStart: ws, points: week.rows[0]!.points },
        reactions: { ...NO_REACTIONS },
        createdAt: nowIso,
      },
      { ifAbsent: true },
    );
  }
  return (await deps.league.getFrozen(SQUAD_ID, ws)) ?? week;
}

// ---------------------------------------------------------------- titles (research R10)

type Cand = { userId: string; name: string; value: number };

/** Every title's candidates for `month` among listed members. `closedMonth`: Iron Streak at month end, else now. */
async function titleCandidates(month: string, closedMonth: boolean, members: ProfileItem[], deps: Pick<Deps, "league" | "squad" | "now">): Promise<Record<TitleId, Cand[]>> {
  const ids = members.map((m) => m.userId);
  const [weekLists, stats, frozen] = await Promise.all([
    Promise.all(monthWeekStarts(month).map((ws) => deps.league.listWeek(SQUAD_ID, ws))),
    deps.squad.batchGetStats(ids),
    deps.league.listFrozen(SQUAD_ID, 8),
  ]);
  const factsBy = new Map<string, WeekFacts[]>();
  for (const i of weekLists.flat()) factsBy.set(i.userId, [...(factsBy.get(i.userId) ?? []), i.facts]);
  const crowns = new Map<string, number>();
  for (const f of frozen) if (f.championId && addDays(f.weekStart, 6).startsWith(month)) crowns.set(f.championId, (crowns.get(f.championId) ?? 0) + 1);
  const now = deps.now();

  const out = Object.fromEntries(TITLE_IDS.map((t) => [t, [] as Cand[]])) as Record<TitleId, Cand[]>;
  for (const m of members) {
    const base = { userId: m.userId, name: m.displayName };
    const counts = monthCounts(factsBy.get(m.userId) ?? [], month);
    const s: SquadStats | undefined = stats.get(m.userId);
    const asOf = closedMonth ? monthEnd(month) : localDate(now, m.timezone);
    const leap = Math.max(0, ...Object.values(s?.lifts ?? {}).map((l) => liftJump(l.monthBests, month)?.pct ?? 0));
    out.consistent.push({ ...base, value: counts.consistent });
    out.ironStreak.push({ ...base, value: s ? streakFigures(s.weeks, asOf, squadSettingsOf(m).weeklyTarget).currentDays : 0 });
    out.prMachine.push({ ...base, value: counts.prMachine });
    out.biggestLeap.push({ ...base, value: leap });
    out.stepLord.push({ ...base, value: stepsShared(m) ? counts.stepLord : 0 });
    out.proteinPro.push({ ...base, value: proteinTargetFor(m) !== undefined ? counts.proteinPro : 0 });
    out.leagueChamp.push({ ...base, value: crowns.get(m.userId) ?? 0 });
  }
  return out;
}

/** Last month's titles, awarded on first need on or after the 1st (one record, one feed card per title). */
export async function ensureTitlesAwarded(deps: Pick<Deps, "league" | "squad" | "now">, clock: LeagueClock, profiles: ProfileItem[]): Promise<TitleAwards> {
  const month = previousMonth(clock.month);
  // The league starts in December 2026: no titles for earlier months (spec rollout: first awards on 1 Jan).
  if (month < LEAGUE_FIRST_MONTH) return { month, awards: [], awardedAt: "" };
  const have = await deps.league.getTitles(SQUAD_ID, month);
  if (have) return have;
  const cands = await titleCandidates(month, true, profiles.filter(isListed), deps);
  const nowIso = deps.now().toISOString();
  const awards: TitleAwards = {
    month,
    awards: TITLE_IDS.flatMap((title) => {
      const s = titleStandings(cands[title]);
      return s ? [{ title, userId: s.leader.userId, value: s.leader.value }] : [];
    }),
    awardedAt: nowIso,
  };
  if (await deps.league.putTitlesIfAbsent(SQUAD_ID, awards)) {
    for (const a of awards.awards) {
      await deps.squad.putFeed(
        {
          userId: a.userId,
          squadId: SQUAD_ID,
          eventId: `title#${month}#${a.title}`,
          kind: "title",
          eventDate: `${clock.month}-01`,
          payload: { month, title: a.title, value: a.value },
          reactions: { ...NO_REACTIONS },
          createdAt: nowIso,
        },
        { ifAbsent: true },
      );
    }
  }
  return awards;
}

const titlesByMember = (awards: TitleAwards | null) => {
  const m = new Map<string, TitleId[]>();
  for (const a of awards?.awards ?? []) m.set(a.userId, [...(m.get(a.userId) ?? []), a.title]);
  return m;
};

// ---------------------------------------------------------------- reads

/** GET /squad/league (live week): board, you, rival, last podium, title race. */
export async function loadLeague(viewerId: string, deps: Deps): Promise<Omit<LeagueResponse, "viewer">> {
  const clock = await squadClock(deps);
  const profiles = await deps.profiles.listCommunity();
  const me = profiles.find((p) => p.userId === viewerId);
  const listed = profiles.filter(isListed);
  const [items, frozen, awards] = await Promise.all([
    deps.league.listWeek(SQUAD_ID, clock.weekStart),
    ensureWeekFrozen(deps, clock, profiles),
    ensureTitlesAwarded(deps, clock, profiles),
  ]);
  const byUser = new Map(items.map((i) => [i.userId, i]));
  const held = titlesByMember(awards);
  const pub = (p: ProfileItem) => squadMember(p, viewerId, deps.avatars);

  const { ranked, notStarted } = rankLeague(
    listed.map((p) => {
      const i = byUser.get(p.userId);
      return {
        userId: p.userId,
        points: i?.points ?? 0,
        reachedAt: i?.reachedAt ?? "",
        startPoints: !i ? 0 : i.dayStart.date === clock.today ? i.dayStart.points : i.points,
      };
    }),
    clock.today !== clock.weekStart,
  );
  const profileOf = new Map(profiles.map((p) => [p.userId, p]));
  const breakdownFor = (id: string) => {
    const i = byUser.get(id);
    return i ? breakdownOf(scoreWeek(i.facts).events) : [];
  };

  const rows = await Promise.all(
    ranked.map(async (r) => ({
      member: await pub(profileOf.get(r.userId)!),
      rank: r.rank,
      points: r.points,
      movement: r.movement,
      breakdown: breakdownFor(r.userId),
      titles: held.get(r.userId) ?? [],
      champion: frozen.championId === r.userId,
    })),
  );

  // You: rank among listed members; a hidden viewer keeps their own points, unranked.
  const mine = byUser.get(viewerId);
  const myPoints = mine?.points ?? 0;
  const myIdx = ranked.findIndex((r) => r.userId === viewerId);
  const above = myIdx >= 0 ? ranked.filter((r) => r.points > myPoints).at(-1) : undefined;
  const below = myIdx >= 0 ? ranked.find((r) => r.points < myPoints) : undefined;
  const nameOf = (id: string) => profileOf.get(id)!.displayName;
  const gap = above
    ? { name: nameOf(above.userId), points: above.points - myPoints, direction: "behind" as const }
    : myIdx >= 0 && below
      ? { name: nameOf(below.userId), points: myPoints - below.points, direction: "ahead" as const }
      : null;

  let rival: LeagueResponse["rival"] = null;
  if (me && myIdx >= 0 && ranked.length >= 3) {
    if (above) {
      const facts: WeekFacts = mine?.facts ?? { target: squadSettingsOf(me).weeklyTarget, streakAtStart: 0, workoutDays: [], prs: [], stepsDays: [], proteinDays: [] };
      const path = rivalPath({
        facts,
        weekStart: clock.weekStart,
        today: clock.today,
        gap: above.points - myPoints,
        canSteps: stepsShared(me),
        canProtein: proteinTargetFor(me) !== undefined,
      });
      rival = { mode: "catch", member: await pub(profileOf.get(above.userId)!), gap: above.points - myPoints, path };
    } else if (below) {
      rival = { mode: "lead", member: await pub(profileOf.get(below.userId)!), gap: myPoints - below.points };
    }
  }

  const podiumRows = frozen.rows.filter((r) => r.rank <= 3 && profileOf.has(r.userId) && isListed(profileOf.get(r.userId)!));
  const lastPodium =
    ranked.length === 0 && podiumRows.length > 0
      ? { weekStart: frozen.weekStart, rows: await Promise.all(podiumRows.map(async (r) => ({ member: await pub(profileOf.get(r.userId)!), rank: r.rank, points: r.points }))) }
      : null;

  const cands = await titleCandidates(clock.month, false, listed, deps);
  const titleRace = (
    await Promise.all(
      TITLE_IDS.map(async (title) => {
        const s = titleStandings(cands[title]);
        if (!s) return null;
        return {
          title,
          leader: { member: await pub(profileOf.get(s.leader.userId)!), value: s.leader.value },
          runnerUp: { member: await pub(profileOf.get(s.runnerUp.userId)!), value: s.runnerUp.value },
        };
      }),
    )
  ).filter((r) => r !== null);

  return {
    week: { start: clock.weekStart, end: clock.weekEnd, endsAt: clock.endsAt },
    rows,
    notStarted: await Promise.all(notStarted.map((id) => pub(profileOf.get(id)!))),
    you: { rank: myIdx >= 0 ? ranked[myIdx]!.rank : null, points: myPoints, breakdown: breakdownFor(viewerId), gap },
    rival,
    joinPrompt: myPoints === 0,
    lastPodium,
    titleRace,
    month: clock.month,
  };
}

/** `?week=`: a closed week (frozen ranks; your breakdown may include later edits, FR-018). */
export async function loadClosedWeek(viewerId: string, ws: string, deps: Deps) {
  const clock = await squadClock(deps);
  const profiles = await deps.profiles.listCommunity();
  const frozen = ws === addDays(clock.weekStart, -7) ? await ensureWeekFrozen(deps, clock, profiles) : await deps.league.getFrozen(SQUAD_ID, ws);
  const mine = await deps.league.getWeek(viewerId, ws);
  const byId = new Map(profiles.map((p) => [p.userId, p]));
  const rows = await Promise.all(
    (frozen?.rows ?? []).map(async (r) => {
      const p = byId.get(r.userId);
      return { member: p && visibleTo(p, viewerId) ? await squadMember(p, viewerId, deps.avatars) : null, rank: r.rank, points: r.points, champion: frozen!.championId === r.userId };
    }),
  );
  return {
    week: { start: ws, end: addDays(ws, 6) },
    frozen: frozen !== null,
    rows,
    you: {
      rank: frozen?.rows.find((r) => r.userId === viewerId)?.rank ?? null,
      points: mine?.points ?? 0,
      breakdown: mine ? breakdownOf(scoreWeek(mine.facts).events) : [],
    },
  };
}

/** `?history=1`: closed weeks, newest first. */
export async function loadHistory(viewerId: string, deps: Deps) {
  const clock = await squadClock(deps);
  const profiles = await deps.profiles.listCommunity();
  await ensureWeekFrozen(deps, clock, profiles);
  const byId = new Map(profiles.map((p) => [p.userId, p]));
  const weeks = await deps.league.listFrozen(SQUAD_ID, 52);
  return {
    weeks: await Promise.all(
      weeks.map(async (w) => {
        const p = w.championId ? byId.get(w.championId) : undefined;
        return {
          weekStart: w.weekStart,
          champion: p && visibleTo(p, viewerId) ? await squadMember(p, viewerId, deps.avatars) : null,
          noWinner: w.championId === null,
          yourRank: w.rows.find((r) => r.userId === viewerId)?.rank ?? null,
        };
      }),
    ),
  };
}

/** GET /me: the crown and this month's title holders among members the viewer can see (FR-015, FR-029). */
export async function leagueBadges(viewerId: string, deps: Deps): Promise<LeagueBadges> {
  try {
    const clock = await squadClock(deps);
    const profiles = await deps.profiles.listCommunity();
    const [frozen, awards] = await Promise.all([ensureWeekFrozen(deps, clock, profiles), deps.league.getTitles(SQUAD_ID, previousMonth(clock.month))]);
    const seen = new Set(profiles.filter((p) => visibleTo(p, viewerId) && isListed(p)).map((p) => p.userId));
    return {
      championId: frozen.championId && seen.has(frozen.championId) ? frozen.championId : null,
      titles: [...titlesByMember(awards)].filter(([id]) => seen.has(id)).map(([userId, titles]) => ({ userId, titles })),
    };
  } catch (err) {
    console.error("league badges failed", err instanceof Error ? err.name : "unknown");
    return NO_LEAGUE_BADGES;
  }
}

/** GET /squad/members/{id}: crowns won and titles held this month. */
export async function memberLeague(memberId: string, deps: Pick<Deps, "league" | "squad" | "now">): Promise<{ crowns: number; titles: TitleId[] }> {
  const clock = await squadClock(deps);
  const [frozen, awards] = await Promise.all([deps.league.listFrozen(SQUAD_ID, 520), deps.league.getTitles(SQUAD_ID, previousMonth(clock.month))]);
  return { crowns: frozen.filter((f) => f.championId === memberId).length, titles: titlesByMember(awards).get(memberId) ?? [] };
}

/** GET /squad/pulse: the Workouts strip line (FR-022). */
export async function pulseLeague(viewer: ProfileItem, profiles: ProfileItem[], deps: Pick<Deps, "league" | "squad" | "now">): Promise<PulseLeague> {
  const clock = await squadClock(deps);
  const items = await deps.league.listWeek(SQUAD_ID, clock.weekStart);
  const listed = new Map(profiles.filter(isListed).map((p) => [p.userId, p]));
  const mine = items.find((i) => i.userId === viewer.userId)?.points ?? 0;
  const others = items.filter((i) => i.userId !== viewer.userId && listed.has(i.userId) && i.points > 0);
  if (mine === 0 || !isListed(viewer)) return { rank: null, points: mine, above: null, leadOver: null };
  const aboveRows = others.filter((o) => o.points > mine).sort((a, b) => a.points - b.points || b.reachedAt.localeCompare(a.reachedAt));
  const below = others.filter((o) => o.points < mine).sort((a, b) => b.points - a.points)[0];
  const above = aboveRows[0];
  return {
    rank: 1 + aboveRows.length,
    points: mine,
    above: above ? { name: listed.get(above.userId)!.displayName, gap: above.points - mine } : null,
    leadOver: !above && below ? { name: listed.get(below.userId)!.displayName, gap: mine - below.points } : null,
  };
}
