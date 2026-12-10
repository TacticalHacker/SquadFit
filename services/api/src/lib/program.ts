import {
  EDIT_WINDOW_DAYS,
  PROGRAM_CARD_DAYS,
  PROGRAM_SETTLE_DAYS,
  SQUAD_ID,
  addDays,
  canJoin,
  clearTarget,
  dateRange,
  dayResult,
  isWorkoutEntry,
  joinDateFor,
  joinUntil,
  localDate,
  memberWindow,
  mergeCounted,
  milestoneChanges,
  openChecks,
  programDay,
  programEndDate,
  programGoalProgress,
  programStatus,
  programWeeks,
  proteinByDay,
  sessionTrend,
  weekSummary,
  type CheckId,
  type DayFacts,
  type Program,
  type ProgramCardResponse,
  type ProgramInfo,
  type ProgramMeRequest,
  type ProgramSave,
  type ProgramStatus,
  type ProgramYou,
  type PulseProgram,
  type SquadEntry,
} from "@calci/shared";
import type { APIGatewayProxyResultV2 } from "aws-lambda";
import type { Deps } from "./deps";
import { apiError } from "./http";
import { squadSettingsOf, stepSettingsOf, type ProfileItem } from "./profile-repo";
import type { Membership } from "./program-repo";
import { safeRefreshProtein } from "./protein-events";
import { NO_REACTIONS } from "./squad-repo";
import { squadMember, visibleTo } from "./squad-view";

/**
 * Feature 027 (squad programs), research R2–R10. Counted days are rebuilt after every write that can change them (the
 * same hooks as the league) and read back with one gsi query. Status comes from the squad calendar (no scheduler).
 * Never log goals, weights, counted days, names or program text (constitution VI).
 */

export type ProgramDeps = Pick<Deps, "profiles" | "workouts" | "squad" | "activity" | "food" | "programs" | "now">;

const ACTIVE: readonly ProgramStatus[] = ["live", "settling"];
const isListed = (p: ProfileItem) => squadSettingsOf(p).leaderboardVisible;
const momentPrefix = (programId: string) => `prog#${programId}#`;
const confirmedProtein = (p: ProfileItem) => (p.targetsConfirmedAt !== undefined && p.dailyProteinTarget !== undefined ? p.dailyProteinTarget : null);

export async function squadToday(deps: Pick<Deps, "squad" | "now">): Promise<string> {
  const settings = await deps.squad.getSquadSettings(SQUAD_ID);
  return localDate(deps.now(), settings.timezone);
}

export function programInfo(p: Program, today: string): ProgramInfo {
  const status = programStatus(p, today);
  return {
    programId: p.programId,
    name: p.name,
    pitch: p.pitch,
    startDate: p.startDate,
    lengthDays: p.lengthDays,
    endDate: programEndDate(p),
    status,
    checks: p.checks,
    clearDays: p.clearDays,
    sections: p.sections,
    weekFocus: p.weekFocus,
    suggestedTargets: p.suggestedTargets,
    joinUntil: joinUntil(p),
    day: status === "live" ? programDay(p, today) : null,
  };
}

/** The program the Squad card shows: live/settling, else the nearest upcoming, else one that ended ≤ 7 days ago. */
export function currentProgram(programs: readonly Program[], today: string): Program | null {
  const shown = programs.filter((p) => p.publishedAt && !p.cancelledAt);
  const by = (s: ProgramStatus) => shown.filter((p) => programStatus(p, today) === s).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const live = by("live")[0] ?? by("settling")[0];
  if (live) return live;
  const upcoming = by("upcoming")[0];
  if (upcoming) return upcoming;
  const ended = by("ended").filter((p) => today <= addDays(programEndDate(p), PROGRAM_SETTLE_DAYS + PROGRAM_CARD_DAYS));
  return ended.at(-1) ?? null;
}

// ---------------------------------------------------------------- day facts (R5)

type FoodItem = Awaited<ReturnType<Deps["food"]["listEntriesInRange"]>>[number];
type EntryItem = Awaited<ReturnType<Deps["workouts"]["listEntriesInRange"]>>[number];
type ActivityItem = Awaited<ReturnType<Deps["activity"]["listRange"]>>[number];

/** One `DayFacts` per date from the member's own logs (no calories: constitution V). */
export function buildDayFacts(dates: readonly string[], food: readonly FoodItem[], entries: readonly EntryItem[], activity: readonly ActivityItem[], profile: ProfileItem): Map<string, DayFacts> {
  const meals = new Map<string, Set<string>>();
  for (const f of food) meals.set(f.date, (meals.get(f.date) ?? new Set()).add(f.meal));
  const workoutDays = new Set(entries.filter((e) => isWorkoutEntry(e as unknown as SquadEntry)).map((e) => e.date));
  const steps = new Map(activity.map((a) => [a.date, a.steps] as const));
  const protein = proteinByDay(food);
  const stepGoal = stepSettingsOf(profile).dailyStepGoal;
  const proteinTarget = confirmedProtein(profile);
  return new Map(
    dates.map((d) => [
      d,
      { mealsLogged: meals.get(d)?.size ?? 0, workoutDay: workoutDays.has(d), steps: steps.get(d) ?? null, stepGoal, protein: protein.get(d)?.protein ?? 0, proteinTarget },
    ]),
  );
}

async function readFacts(profile: ProfileItem, from: string, to: string, deps: ProgramDeps) {
  const [food, entries, activity] = await Promise.all([
    deps.food.listEntriesInRange(profile.userId, from, to),
    deps.workouts.listEntriesInRange(profile.userId, from, to),
    deps.activity.listRange(profile.userId, from, to),
  ]);
  return { facts: buildDayFacts(dateRange(from, to), food, entries, activity, profile), food, entries };
}

// ---------------------------------------------------------------- refresh (R2, R3, R6)

/** The member's active membership (joined, program live or settling) with its program. */
async function activeMembership(userId: string, today: string, deps: Pick<Deps, "programs">, statuses: readonly string[] = ACTIVE) {
  for (const m of await deps.programs.listMemberships(userId)) {
    if (m.leftAt) continue;
    const program = await deps.programs.getProgram(m.programId);
    if (program && statuses.includes(programStatus(program, today))) return { m, program };
  }
  return null;
}

/**
 * Rebuild one membership's counted days for the edit window (or the whole window when `full`), then its milestones,
 * cleared date and feed moments. Returns the toast figures for the member's today.
 */
export async function refreshMembership(profile: ProfileItem, m: Membership, program: Program, deps: ProgramDeps, full = false): Promise<ProgramSave> {
  const today = localDate(deps.now(), profile.timezone);
  const window = memberWindow(m.joinDate, program);
  const from = full ? window.from : [window.from, addDays(today, -EDIT_WINDOW_DAYS)].sort()[1]!;
  const to = [window.to, today].sort()[0]!;
  const fresh = new Map<string, boolean>();
  if (from <= to) {
    const { facts } = await readFacts(profile, from, to, deps);
    for (const [d, f] of facts) fresh.set(d, dayResult(program.checks, f).counts);
  }
  const target = clearTarget(program.clearDays, window.days, program.lengthDays);
  const wasToday = m.counted.includes(today);
  let current = m;
  for (let attempt = 0; attempt < 2; attempt++) {
    const counted = mergeCounted(current.counted.filter((d) => d >= window.from && d <= window.to), fresh);
    const ms = milestoneChanges({ milestones: current.milestones, clearedAt: current.clearedAt ?? null }, counted, target, program.lengthDays);
    const next: Membership = {
      ...current,
      counted,
      milestones: ms.milestones,
      ...(ms.clearedAt ? { clearedAt: ms.clearedAt } : {}),
      version: current.version + 1,
      updatedAt: deps.now().toISOString(),
    };
    const same = JSON.stringify([current.counted, current.milestones, current.clearedAt ?? null]) === JSON.stringify([next.counted, next.milestones, next.clearedAt ?? null]);
    if (!same && (await deps.programs.putMembership(next, current.version)) === "stale") {
      const reread = await deps.programs.getMembership(m.userId, m.programId);
      if (!reread || reread.leftAt) break;
      current = reread;
      continue;
    }
    await syncMoments(profile, program, same ? current : next, ms.feed, deps);
    current = same ? current : next;
    break;
  }
  const day = programDay(program, today);
  const countsNow = current.counted.includes(today);
  return day === null ? null : { day, countsNow, newlyCounted: countsNow && !wasToday };
}

/** Feed moments for a listed member follow the wanted set; a hidden member has none (R6, U2). */
async function syncMoments(profile: ProfileItem, program: Program, m: Membership, feed: { d7: boolean; d14: boolean; cleared: boolean }, deps: ProgramDeps) {
  const prefix = momentPrefix(program.programId);
  const existing = new Map(
    (await deps.squad.listMemberFeed(profile.userId)).filter((f) => f.eventId.startsWith(prefix)).map((f) => [f.eventId.slice(prefix.length), f] as const),
  );
  const listed = isListed(profile) && !m.leftAt;
  const want = new Map<string, { kind: "program_joined" | "program_milestone" | "program_cleared"; days: number | null; date: string }>();
  if (listed) {
    // The day they tapped Join, not `joinDate` (the program's start when joining early, which can be in the future).
    want.set("joined", { kind: "program_joined", days: null, date: localDate(new Date(m.joinedAt), profile.timezone) });
    if (feed.d7 && m.milestones.d7) want.set("d7", { kind: "program_milestone", days: 7, date: m.milestones.d7 });
    if (feed.d14 && m.milestones.d14) want.set("d14", { kind: "program_milestone", days: 14, date: m.milestones.d14 });
    if (feed.cleared && m.clearedAt) want.set("cleared", { kind: "program_cleared", days: m.counted.length, date: m.clearedAt });
  }
  for (const moment of existing.keys()) if (!want.has(moment)) await deps.squad.deleteFeed(profile.userId, prefix + moment);
  for (const [moment, w] of want) {
    const had = existing.get(moment);
    if (had) {
      // Repairs a moment stored with a wrong date; reactions, createdAt (feed order) and listing are kept.
      if (had.eventDate !== w.date) await deps.squad.putFeed({ ...had, eventDate: w.date });
      continue;
    }
    await deps.squad.putFeed(
      {
        userId: profile.userId,
        squadId: SQUAD_ID,
        eventId: prefix + moment,
        kind: w.kind,
        eventDate: w.date,
        payload: { programId: program.programId, name: program.name, ...(w.days !== null ? { days: w.days } : {}) },
        reactions: { ...NO_REACTIONS },
        createdAt: deps.now().toISOString(),
      },
      { ifAbsent: true },
    );
  }
}

export async function refreshProgram(userId: string, deps: ProgramDeps): Promise<ProgramSave> {
  const profile = await deps.profiles.get(userId);
  if (!profile) return null;
  const today = await squadToday(deps);
  const active = await activeMembership(userId, today, deps);
  if (active) return refreshMembership(profile, active.m, active.program, deps);
  // Joined but not started: nothing to count yet; keep the "joined" moment in step (repairs one stored with a wrong date).
  const upcoming = await activeMembership(userId, today, deps, ["upcoming"]);
  if (upcoming) await syncMoments(profile, upcoming.program, upcoming.m, { d7: false, d14: false, cleared: false }, deps);
  return null;
}

/** Never throws: the write already succeeded and the next write repairs it. Logs only the error name. */
export async function safeRefreshProgram(userId: string, deps: ProgramDeps): Promise<ProgramSave> {
  try {
    return await refreshProgram(userId, deps);
  } catch (err) {
    console.error("program refresh failed", err instanceof Error ? err.name : "unknown");
    return null;
  }
}

// ---------------------------------------------------------------- join / goal / leave (R10)

type Result = { ok: true } | { ok: false; response: APIGatewayProxyResultV2 };
const fail = (status: number, code: Parameters<typeof apiError>[1], message: string, fields?: Record<string, string>): Result => ({ ok: false, response: apiError(status, code, message, fields) });

async function membershipsWithPrograms(userId: string, deps: Pick<Deps, "programs">) {
  const out: { m: Membership; program: Program }[] = [];
  for (const m of await deps.programs.listMemberships(userId)) {
    const program = await deps.programs.getProgram(m.programId);
    if (program) out.push({ m, program });
  }
  return out;
}

/** Protein goals need a confirmed target; `targets` or the program's suggestion confirm one in the same request. */
async function applyTargets(profile: ProfileItem, program: Program, body: Extract<ProgramMeRequest, { action: "join" | "goal" }>, deps: Deps): Promise<Result> {
  const chosen = "targets" in body && body.targets ? body.targets : "useSuggestedTargets" in body && body.useSuggestedTargets ? program.suggestedTargets : null;
  if (chosen) {
    await deps.profiles.setTargets(profile.userId, chosen, deps.now().toISOString());
    await safeRefreshProtein(profile.userId, deps);
    return { ok: true };
  }
  if (body.goal.type === "protein" && confirmedProtein(profile) === null) {
    return fail(422, "PROTEIN_TARGET_REQUIRED", "Confirm a daily protein target to pick this goal");
  }
  return { ok: true };
}

export async function applyProgramAction(callerId: string, body: ProgramMeRequest, deps: Deps): Promise<Result> {
  const [program, profile] = await Promise.all([deps.programs.getProgram(body.programId), deps.profiles.get(callerId)]);
  if (!program || !program.publishedAt || !profile) return fail(404, "NOT_FOUND", "Program not found");
  const today = await squadToday(deps);
  const status = programStatus(program, today);
  const existing = await deps.programs.getMembership(callerId, program.programId);
  const nowIso = deps.now().toISOString();

  if (body.action === "leave") {
    if (!existing || existing.leftAt) return { ok: true }; // idempotent
    const left: Membership = { ...existing, leftAt: nowIso, version: existing.version + 1, updatedAt: nowIso };
    await deps.programs.putMembership(left, existing.version);
    for (const f of (await deps.squad.listMemberFeed(callerId)).filter((x) => x.eventId.startsWith(momentPrefix(program.programId)))) {
      await deps.squad.deleteFeed(callerId, f.eventId);
    }
    return { ok: true };
  }

  if (body.action === "goal") {
    if (!existing || existing.leftAt) return fail(409, "NOT_JOINED", "You're not in this program");
    if (status === "ended" || status === "cancelled") return fail(409, "PROGRAM_ENDED", "This program has ended");
    const t = await applyTargets(profile, program, body, deps);
    if (!t.ok) return t;
    await deps.programs.putMembership({ ...existing, goal: body.goal, version: existing.version + 1, updatedAt: nowIso }, existing.version);
    return { ok: true };
  }

  // join
  if (!existing || existing.leftAt) {
    const check = canJoin(program, today, (await membershipsWithPrograms(callerId, deps)).map(({ m, program: p }) => ({ program: p, left: !!m.leftAt })));
    if (check === "JOIN_CLOSED") return fail(409, "JOIN_CLOSED", "Joining has closed for this program");
    if (check === "IN_PROGRAM") return fail(409, "IN_PROGRAM", "You're already in another program", { programId: "Leave your current program first" });
  }
  const t = await applyTargets(profile, program, body, deps);
  if (!t.ok) return t;
  const fresh = (await deps.profiles.get(callerId)) ?? profile;
  const memberToday = localDate(deps.now(), fresh.timezone);
  const joinDate = joinDateFor(program.startDate, memberToday, existing?.joinDate);
  const { leftAt: _left, ...base } = existing ?? ({} as Partial<Membership>);
  const m: Membership = {
    counted: [],
    milestones: {},
    ...base,
    userId: callerId,
    programId: program.programId,
    joinedAt: existing && !existing.leftAt ? existing.joinedAt : nowIso,
    joinDate,
    goal: body.goal,
    version: (existing?.version ?? 0) + 1,
    updatedAt: nowIso,
  };
  if ((await deps.programs.putMembership(m, existing?.version ?? 0)) === "stale") return fail(409, "STALE", "Please try again");
  if (ACTIVE.includes(status)) await refreshMembership(fresh, m, program, deps, true);
  else await syncMoments(fresh, program, m, { d7: false, d14: false, cleared: false }, deps);
  return { ok: true };
}

// ---------------------------------------------------------------- reads (R8, R9)

/** GET /squad/program: the card, the squad row and the caller's own block. */
export async function loadProgramCard(caller: { userId: string; isAdmin: boolean }, programId: string | undefined, deps: Deps): Promise<ProgramCardResponse | "not_found"> {
  const today = await squadToday(deps);
  let program: Program | null;
  if (programId) {
    program = await deps.programs.getProgram(programId);
    if (!program || (!program.publishedAt && !caller.isAdmin)) return "not_found";
  } else {
    program = currentProgram(await deps.programs.listPrograms(SQUAD_ID), today);
  }
  if (!program) return { program: null, squad: null, you: null };
  const info = programInfo(program, today);
  const [joined, community] = await Promise.all([deps.programs.listJoined(program.programId), deps.profiles.listCommunity()]);
  const byId = new Map(community.map((p) => [p.userId, p]));
  const rows = joined.filter((m) => byId.has(m.userId));
  const countsToday = (m: Membership) => m.counted.includes(localDate(deps.now(), byId.get(m.userId)!.timezone));
  const members = await Promise.all(
    rows
      .filter((m) => visibleTo(byId.get(m.userId)!, caller.userId))
      .map(async (m) => ({ member: await squadMember(byId.get(m.userId)!, caller.userId, deps.avatars), countedDays: m.counted.length, todayCounted: countsToday(m), cleared: !!m.clearedAt })),
  );
  const squad = { joined: rows.length, showedUpToday: rows.filter(countsToday).length, members };
  const profile = byId.get(caller.userId) ?? (await deps.profiles.get(caller.userId));
  return { program: info, squad, you: profile ? await loadYou(profile, program, today, deps) : null };
}

async function loadYou(profile: ProfileItem, program: Program, today: string, deps: Deps): Promise<ProgramYou> {
  const all = await membershipsWithPrograms(profile.userId, deps);
  const m = all.find((x) => x.program.programId === program.programId)?.m ?? null;
  const joined = !!m && !m.leftAt;
  const check = joined ? "ok" : canJoin(program, today, all.map(({ m: x, program: p }) => ({ program: p, left: !!x.leftAt })));
  const status = programStatus(program, today);
  const memberToday = localDate(deps.now(), profile.timezone);
  const window = m ? memberWindow(m.joinDate, program) : memberWindow(memberToday > program.startDate ? memberToday : program.startDate, program);
  const target = clearTarget(program.clearDays, window.days, program.lengthDays);
  const base: ProgramYou = {
    joined,
    canJoin: check === "ok" && !joined,
    joinBlockedBy: joined ? null : check === "JOIN_CLOSED" ? "closed" : check === "IN_PROGRAM" ? "in_other_program" : null,
    goal: m?.goal ?? null,
    joinDate: m?.joinDate ?? null,
    windowDays: window.days,
    target,
    countedDays: m?.counted.length ?? 0,
    counted: m?.counted ?? [],
    today: null,
    milestones: { d7: m?.milestones.d7 ?? null, d14: m?.milestones.d14 ?? null },
    clearedAt: m?.clearedAt ?? null,
    goalProgress: null,
    weeks: [],
    final: status === "ended",
    proteinTargetConfirmed: confirmedProtein(profile) !== null,
  };
  if (!m || !joined || status === "upcoming") return base;

  // Own data only, computed on read and never stored (R8).
  const end = [window.to, memberToday].sort()[0]!;
  // The member's window hasn't started yet (a join date after today): nothing to read, and a backwards key range
  // would make DynamoDB refuse the whole card.
  if (end < window.from) return base;
  const gymFrom = addDays(window.from, -28);
  const [weighIns, entries, food] = await Promise.all([
    deps.weights.listRange(profile.userId, addDays(window.from, -7), end),
    deps.workouts.listEntriesInRange(profile.userId, gymFrom, end),
    deps.food.listEntriesInRange(profile.userId, window.from, end),
  ]);
  const sessions = sessionTrend(entries as unknown as SquadEntry[]);
  const proteinTarget = confirmedProtein(profile);
  const proteinDays = m.goal.type === "protein" && proteinTarget !== null ? proteinByDay(food) : null;
  const weeks = programWeeks(program)
    .filter((w) => w.from <= memberToday && w.to >= window.from)
    .map((w) =>
      weekSummary({
        week: w,
        windowFrom: window.from,
        counted: m.counted,
        weighIns,
        sessions,
        proteinDays: proteinDays ? [...proteinDays].filter(([d, v]) => d >= w.from && d <= w.to && d >= window.from && v.protein >= proteinTarget!).length : null,
      }),
    );
  let todayBlock: ProgramYou["today"] = null;
  const day = programDay(program, memberToday);
  if (status === "live" && day !== null && memberToday >= window.from) {
    const activity = await deps.activity.listRange(profile.userId, memberToday, memberToday);
    const facts = buildDayFacts([memberToday], food.filter((f) => f.date === memberToday), entries.filter((e) => e.date === memberToday), activity, profile).get(memberToday)!;
    const open = openChecks(program.checks, facts);
    const yesterday = addDays(memberToday, -1);
    todayBlock = {
      date: memberToday,
      counts: dayResult(program.checks, facts).counts,
      open: open.open,
      mealsNeeded: open.mealsNeeded,
      day,
      afterGap: yesterday >= window.from && !m.counted.includes(yesterday),
    };
  }
  return { ...base, today: todayBlock, goalProgress: programGoalProgress(m.goal, m.joinDate, weighIns, end), weeks };
}

/** The Workouts strip line (FR-013): the caller's live progress, or the teaser while joining is open. */
export async function loadPulseProgram(profile: ProfileItem, deps: Deps): Promise<PulseProgram> {
  const today = await squadToday(deps);
  const program = currentProgram(await deps.programs.listPrograms(SQUAD_ID), today);
  if (!program) return null;
  const status = programStatus(program, today);
  if (status !== "upcoming" && status !== "live" && status !== "settling") return null;
  const m = await deps.programs.getMembership(profile.userId, program.programId);
  const joined = !!m && !m.leftAt;
  const base = { programId: program.programId, name: program.name, status, startDate: program.startDate, joined, lengthDays: program.lengthDays };
  if (!joined) {
    if (today > joinUntil(program)) return null;
    return { ...base, day: status === "live" ? programDay(program, today) : null, countedDays: 0, target: 0, todayCounted: false, open: [], mealsNeeded: 0 };
  }
  const memberToday = localDate(deps.now(), profile.timezone);
  const window = memberWindow(m.joinDate, program);
  const target = clearTarget(program.clearDays, window.days, program.lengthDays);
  let open: CheckId[] = [];
  let mealsNeeded = 0;
  if (status === "live" && memberToday >= window.from && memberToday <= window.to) {
    const { facts } = await readFacts(profile, memberToday, memberToday, deps);
    const o = openChecks(program.checks, facts.get(memberToday)!);
    open = o.open;
    mealsNeeded = o.mealsNeeded;
  }
  return { ...base, day: programDay(program, memberToday), countedDays: m.counted.length, target, todayCounted: m.counted.includes(memberToday), open, mealsNeeded };
}

/** Profile line + badge count (FR-016). Cleared programs count even after leaving (U3). */
export async function memberProgram(ownerId: string, deps: Pick<Deps, "programs" | "squad" | "now">) {
  const today = await squadToday(deps);
  const all = await membershipsWithPrograms(ownerId, deps);
  const current = all.find(({ m, program }) => !m.leftAt && ACTIVE.includes(programStatus(program, today)));
  return {
    program: current ? { programId: current.program.programId, name: current.program.name, countedDays: current.m.counted.length, cleared: !!current.m.clearedAt } : null,
    programsCleared: all.filter(({ m }) => m.clearedAt).length,
  };
}

/** The member's own program block for their AI agent (FR-022). */
export async function programContext(userId: string, deps: Deps) {
  const profile = await deps.profiles.get(userId);
  if (!profile) return null;
  const today = await squadToday(deps);
  const all = await membershipsWithPrograms(userId, deps);
  const hit = all.find(({ m, program }) => !m.leftAt && ["upcoming", "live", "settling"].includes(programStatus(program, today)));
  if (!hit) return null;
  const { m, program } = hit;
  const status = programStatus(program, today);
  const memberToday = localDate(deps.now(), profile.timezone);
  const window = memberWindow(m.joinDate, program);
  let todayBlock: { counts: boolean; open: string[]; mealsNeeded: number } | null = null;
  if (status === "live" && memberToday >= window.from && memberToday <= window.to) {
    const { facts } = await readFacts(profile, memberToday, memberToday, deps);
    const f = facts.get(memberToday)!;
    todayBlock = { counts: dayResult(program.checks, f).counts, ...openChecks(program.checks, f) };
  }
  return {
    name: program.name,
    status,
    day: programDay(program, memberToday),
    lengthDays: program.lengthDays,
    checks: program.checks,
    goal: m.goal,
    countedDays: m.counted.length,
    target: clearTarget(program.clearDays, window.days, program.lengthDays),
    today: todayBlock,
    clearedAt: m.clearedAt ?? null,
  };
}
