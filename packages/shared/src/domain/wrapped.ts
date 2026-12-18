import { addDays } from "./day";
import { rankRows } from "./squad";
import { weekStart } from "./week";

/**
 * SquadFit Wrapped 2026 (feature 038): the pure rules behind the year-end story (window, period, ghost race, roasts).
 * Dates are plain `YYYY-MM-DD` strings: the window is compared in the squad timezone, and weeks are each member's own
 * local Mon–Sun weeks, already so in their stats.
 */
export const WRAPPED_2026 = {
  year: 2026,
  /** A Sunday: the last days of December are not in it. */
  periodEnd: "2026-12-27",
  /** Guard against bad data: the Monday of the week holding 1 Jan 2026. */
  earliestStart: "2025-12-29",
  opensOn: "2026-12-30",
  closesOn: "2027-01-31",
} as const;

export const LANES_MAX = 8;
export const ROASTS_MAX = 3;

/** Whole days in the squad timezone. Only the opening date can be moved (dev stage, research R3). */
export function isWrappedOpen(squadToday: string, opensOn: string = WRAPPED_2026.opensOn): boolean {
  return opensOn <= squadToday && squadToday <= WRAPPED_2026.closesOn;
}

export interface WrappedPeriod {
  start: string;
  end: string;
  weeks: { start: string; end: string }[];
}

/**
 * Whole weeks from the Monday of the earliest first workout among the members visible on the leaderboard (a hidden
 * member's dates never move it), else of the caller's own, up to 27 Dec. Empty when nobody trained by then.
 */
export function wrappedPeriod(visibleFirstDates: readonly (string | null)[], callerFirstDate: string | null): WrappedPeriod {
  const end = WRAPPED_2026.periodEnd;
  const inPeriod = (d: string | null): d is string => d !== null && d <= end;
  const first = visibleFirstDates.filter(inPeriod).sort()[0] ?? (inPeriod(callerFirstDate) ? callerFirstDate : null);
  if (first === null) return { start: end, end, weeks: [] };

  const monday = weekStart(first);
  const start = monday < WRAPPED_2026.earliestStart ? WRAPPED_2026.earliestStart : monday;
  const weeks: WrappedPeriod["weeks"] = [];
  for (let s = start; s <= end; s = addDays(s, 7)) weeks.push({ start: s, end: addDays(s, 6) });
  return { start, end, weeks };
}

// ---------------------------------------------------------------- Ghost race

export interface RaceInput {
  userId: string;
  name: string;
  /** Workout days per period week. */
  weekly: readonly number[];
}

export interface RaceWeek {
  index: number;
  /** Running totals and competition places (1, 1, 3) after this week. */
  totals: Record<string, number>;
  places: Record<string, number>;
  /** Everyone on the highest total, by name; nobody while it is 0. */
  leaders: string[];
  leadChange: boolean;
}

export interface Race {
  weeks: RaceWeek[];
  /** Finishing order: by place, then name. */
  runners: (RaceInput & { total: number; place: number })[];
  leadChanges: number;
}

const totalled = <T extends RaceInput>(runners: readonly T[], totals: ReadonlyMap<string, number>) =>
  rankRows(
    runners.map((r) => ({ ...r, total: totals.get(r.userId) ?? 0 })),
    (r) => [r.total],
    (r) => r.name,
  );

/**
 * The race replayed week by week. A lead change is a week after the first whose leaders are exactly one runner who
 * did not lead alone the week before.
 */
export function buildRace(runners: readonly RaceInput[]): Race {
  const weekCount = Math.max(0, ...runners.map((r) => r.weekly.length));
  const totals = new Map(runners.map((r) => [r.userId, 0]));
  const weeks: RaceWeek[] = [];

  for (let index = 0; index < weekCount; index++) {
    for (const r of runners) totals.set(r.userId, totals.get(r.userId)! + (r.weekly[index] ?? 0));
    const ranked = totalled(runners, totals);
    const top = ranked[0]?.total ?? 0;
    const leaders = top > 0 ? ranked.filter((r) => r.total === top).map((r) => r.userId) : [];
    const before = weeks[index - 1]?.leaders;
    weeks.push({
      index,
      totals: Object.fromEntries(ranked.map((r) => [r.userId, r.total])),
      places: Object.fromEntries(ranked.map((r) => [r.userId, r.rank])),
      leaders,
      leadChange: index > 0 && leaders.length === 1 && !(before!.length === 1 && before![0] === leaders[0]),
    });
  }

  return {
    weeks,
    runners: totalled(runners, totals).map(({ rank, ...r }) => ({ ...r, place: rank })),
    leadChanges: weeks.filter((w) => w.leadChange).length,
  };
}

/** One per week, ids only: the wording (and "You") is the web's (plain.ts). */
export type RaceCaption =
  | { kind: "start"; who: string[]; days: number }
  | { kind: "startTie"; who: string[] }
  | { kind: "final"; who: string[]; days: number; you: { place: number; behind: number } | null }
  | { kind: "finalYou"; days: number; ahead: number; second: string }
  | { kind: "finalTie"; who: string[]; days: number }
  | { kind: "leadChange"; who: string[]; week: number; neverBack: boolean }
  | { kind: "holds"; who: string[]; tiedBehind: string[]; pack: boolean }
  | { kind: "bestWeek"; who: string[]; days: number }
  | { kind: "shared"; who: string[] };

/** "Best week" needs at least this many days. */
const BEST_WEEK_DAYS = 5;
/** Beyond this many runners tied behind the leader, the caption says "the pack". */
const NAMED_BEHIND = 3;

function finalCaption(race: Race, viewerId: string): RaceCaption {
  const winner = race.runners[0]!;
  const leaders = race.weeks.at(-1)!.leaders;
  if (leaders.length > 1) return { kind: "finalTie", who: leaders, days: winner.total };
  const second = race.runners[1];
  if (winner.userId === viewerId) {
    return { kind: "finalYou", days: winner.total, ahead: winner.total - (second?.total ?? 0), second: second?.userId ?? "" };
  }
  const me = race.runners.find((r) => r.userId === viewerId);
  return {
    kind: "final",
    who: [winner.userId],
    days: winner.total,
    you: me ? { place: me.place, behind: winner.total - me.total } : null,
  };
}

function holdsCaption(race: Race, week: RaceWeek, leader: string): RaceCaption {
  const others = race.runners.filter((r) => r.userId !== leader);
  const second = Math.max(0, ...others.map((r) => week.totals[r.userId]!));
  const tied = others
    .filter((r) => week.totals[r.userId] === second)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => r.userId);
  return {
    kind: "holds",
    who: [leader],
    tiedBehind: tied.length >= 2 && tied.length <= NAMED_BEHIND ? tied : [],
    pack: tied.length > NAMED_BEHIND,
  };
}

/** This week's top count, when it is 5+ and that runner's best so far (ties: better place, then name). */
function bestWeekCaption(race: Race, week: RaceWeek): RaceCaption | null {
  const i = week.index;
  const top = Math.max(0, ...race.runners.map((r) => r.weekly[i] ?? 0));
  if (top < BEST_WEEK_DAYS) return null;
  const runner = race.runners
    .filter((r) => r.weekly[i] === top && r.weekly.slice(0, i).every((days) => days < top))
    .sort((a, b) => week.places[a.userId]! - week.places[b.userId]! || a.name.localeCompare(b.name))[0];
  return runner ? { kind: "bestWeek", who: [runner.userId], days: top } : null;
}

/** The first that applies: week 1, the final, a lead change, the same leader, a best week, a shared lead. */
export function raceCaptions(race: Race, viewerId: string): RaceCaption[] {
  const last = race.weeks.length - 1;
  return race.weeks.map((week): RaceCaption => {
    const { index, leaders } = week;
    const sole = leaders.length === 1 ? leaders[0]! : null;
    if (index === 0) return sole ? { kind: "start", who: [sole], days: week.totals[sole]! } : { kind: "startTie", who: leaders };
    if (index === last) return finalCaption(race, viewerId);
    if (sole && week.leadChange) {
      const neverBack = race.weeks.slice(index + 1).every((w) => w.leaders.length === 1 && w.leaders[0] === sole);
      return { kind: "leadChange", who: [sole], week: index + 1, neverBack };
    }
    if (sole) return holdsCaption(race, week, sole);
    return bestWeekCaption(race, week) ?? { kind: "shared", who: leaders };
  });
}

export type RaceGap =
  | { kind: "behind"; ids: string[]; others: number; days: number }
  | { kind: "wonBy"; days: number }
  | { kind: "tiedWin" };

export interface YourRace {
  place: number;
  of: number;
  total: number;
  gap: RaceGap;
  placeByWeek: number[];
  leadersByWeek: string[][];
  comeback: { id: string; from: number; to: number } | null;
}

/** The next total up: two names at most, the rest counted. */
function gapFor(race: Race, me: Race["runners"][number]): RaceGap {
  const others = race.runners.filter((r) => r.userId !== me.userId);
  if (me.place === 1) {
    if (others.some((r) => r.total === me.total)) return { kind: "tiedWin" };
    return { kind: "wonBy", days: me.total - Math.max(0, ...others.map((r) => r.total)) };
  }
  const next = Math.min(...others.filter((r) => r.total > me.total).map((r) => r.total));
  const names = others.filter((r) => r.total === next).map((r) => r.userId);
  return { kind: "behind", ids: names.slice(0, 2), others: Math.max(0, names.length - 2), days: next - me.total };
}

/** The biggest climb from week 1 to the finish, of 2+ places (ties: the better finish, then name). */
function comeback(race: Race): YourRace["comeback"] {
  const first = race.weeks[0];
  let best: YourRace["comeback"] = null;
  // Runners are in finishing order, so on equal climbs the first one seen has the better finish.
  for (const r of race.runners) {
    const from = first?.places[r.userId] ?? r.place;
    if (from - r.place >= 2 && (best === null || from - r.place > best.from - best.to)) {
      best = { id: r.userId, from, to: r.place };
    }
  }
  return best;
}

/** Null when the viewer isn't a runner. */
export function yourRace(race: Race, viewerId: string): YourRace | null {
  const me = race.runners.find((r) => r.userId === viewerId);
  if (!me) return null;
  return {
    place: me.place,
    of: race.runners.length,
    total: me.total,
    gap: gapFor(race, me),
    placeByWeek: race.weeks.map((w) => w.places[viewerId]!),
    leadersByWeek: race.weeks.map((w) => w.leaders),
    comeback: comeback(race),
  };
}

export interface RaceLanes {
  /** You first (when you run), then the finishing order. */
  ids: string[];
  /** Set when you were brought in from below the top lanes. */
  viewerPlace: number | null;
  /** The finish line: the largest final total of all runners. */
  scaleMax: number;
}

export function raceLanes(race: Race, viewerId: string, max: number = LANES_MAX): RaceLanes {
  const me = race.runners.find((r) => r.userId === viewerId);
  const inTop = me !== undefined && race.runners.indexOf(me) < max;
  const shown = race.runners.slice(0, me && !inTop ? max - 1 : max);
  const others = shown.filter((r) => r.userId !== viewerId).map((r) => r.userId);
  return {
    ids: me ? [viewerId, ...others] : others,
    viewerPlace: me && !inTop ? me.place : null,
    scaleMax: Math.max(0, ...race.runners.map((r) => r.total)),
  };
}
