import { addDays, dateRange, localDate } from "./day";
import { GYM_EXERCISES } from "./gym";
import { BIG3_LIFT_IDS, CLUBS, bigLift, longestStreak, rankRows, streakFigures, type ClubId, type SquadStats } from "./squad";

/**
 * Feature 013 (squad v2): the Hall of Fame records and month helpers (the monthly boards were replaced by feature 026's titles). Pure; see specs/013-squad-v2/research.md R1–R8.
 */

export const SQUAD_DEFAULT_TIMEZONE = "Asia/Kolkata";
/** A member needs this many synced days this month to be ranked on Steps (one lucky day is not an average). */
export const STEPS_MIN_DAYS = 3;
export const PR_JUMP_LIFTS = ["gx-bench-press", "gx-barbell-squat", "gx-deadlift", "gx-overhead-press", "gx-barbell-row", "gx-pull-ups"] as const;
const OHP = "gx-overhead-press";

// ---------------------------------------------------------------- months

export const monthOfDate = (date: string) => date.slice(0, 7);
/** The current "YYYY-MM" in the squad's timezone: everyone resets at the same instant (FR-006). */
export const squadMonth = (now: Date, timezone: string) => localDate(now, timezone).slice(0, 7);

/** The member's local dates of `month` up to their today (empty if they are still in an earlier month). */
export function monthDates(month: string, today: string): string[] {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const to = today < last ? today : last;
  return to < first ? [] : dateRange(first, to);
}

// ---------------------------------------------------------------- inputs and rows

export interface SquadBoardMember {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  /** The member's own local date. */
  today: string;
  weeklyTarget: number;
  visible: boolean;
  stats: SquadStats | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const liftName = (id: string) => GYM_EXERCISES.find((e) => e.id === id)?.name ?? id;

/** The highest club badge a member holds, or null. */
export function clubOf(stats: SquadStats | null): ClubId | null {
  let best: ClubId | null = null;
  for (const c of CLUBS) if (stats?.badges?.[c.id]) best = c.id;
  return best;
}

/** All held clubs, lowest first, with the date each was earned. */
export const clubsOf = (stats: SquadStats | null): { club: ClubId; date: string }[] =>
  CLUBS.filter((c) => stats?.badges?.[c.id]).map((c) => ({ club: c.id, date: stats!.badges[c.id]! }));

/** Largest positive gains of `month` over all earlier months, by kg and by percent (research R3). */
export function prJumpOf(stats: SquadStats | null, month: string) {
  let byKg: { kg: number; pct: number; lift: string } | null = null;
  let byPct: { kg: number; pct: number; lift: string } | null = null;
  for (const id of PR_JUMP_LIFTS) {
    const j = liftJump(bigLift(stats, id)?.monthBests, month);
    if (!j) continue;
    const row = { ...j, lift: liftName(id) };
    if (!byKg || row.kg > byKg.kg) byKg = row;
    if (!byPct || row.pct > byPct.pct) byPct = row;
  }
  return byKg && byPct ? { byKg, byPct } : null;
}

export function liftJump(monthBests: Record<string, { e1rm: number }> | undefined, month: string): { kg: number; pct: number } | null {
  const now = monthBests?.[month];
  if (!now) return null;
  let before: number | null = null;
  for (const [ym, v] of Object.entries(monthBests!)) if (ym < month && (before === null || v.e1rm > before)) before = v.e1rm;
  if (before === null) return null; // first logged this month: a baseline, not a jump
  const kg = round1(now.e1rm - before);
  return kg > 0 ? { kg, pct: Math.round((kg / before) * 100) } : null;
}

/**
 * Best-ever estimated Big 3 (and Big 4 with overhead press) plus the names of lifts never logged. `big3Partial` adds up
 * whichever Big 3 lifts are logged, so members still missing one can be listed (unranked) with what they have.
 */
export function strengthOf(stats: SquadStats | null) {
  const best = (id: string) => bigLift(stats, id)?.bestE1rm?.e1rm;
  const ids = [...BIG3_LIFT_IDS, OHP];
  const missing = ids.filter((id) => best(id) === undefined).map(liftName);
  const big3 = BIG3_LIFT_IDS.every((id) => best(id) !== undefined) ? round1(BIG3_LIFT_IDS.reduce((t, id) => t + best(id)!, 0)) : null;
  const big4 = big3 !== null && best(OHP) !== undefined ? round1(big3 + best(OHP)!) : null;
  const big3Partial = round1(BIG3_LIFT_IDS.reduce((t, id) => t + (best(id) ?? 0), 0));
  return { big3, big4, big3Partial, missing };
}

// ---------------------------------------------------------------- hall of fame

export const RECORD_IDS = ["liftBench", "liftSquat", "liftDeadlift", "liftOhp", "big3", "longestStreak", "monthWorkouts", "monthPrJump", "monthImproved", "monthSteps"] as const;
export type RecordId = (typeof RECORD_IDS)[number];
const RECORD_LIFTS: Partial<Record<RecordId, string>> = { liftBench: "gx-bench-press", liftSquat: "gx-barbell-squat", liftDeadlift: "gx-deadlift", liftOhp: OHP };

export interface HallRecord {
  id: RecordId;
  holderId: string | null;
  value: number;
  liftName: string | null;
  date: string | null;
  month: string | null;
}

/**
 * All-time records among members visible to everyone (hidden members never hold one, FR-016). A tie goes to whoever
 * reached it first. `stepMonths` is already gated: monthly step averages of members whose steps are shared.
 */
export function buildHallOfFame(input: {
  members: readonly SquadBoardMember[];
  viewerId: string;
  stepMonths: ReadonlyMap<string, Record<string, number>>;
}): HallRecord[] {
  const members = input.members.filter((m) => m.visible);
  type Cand = { holderId: string; value: number; when: string; liftName?: string };
  const pick = (cands: Cand[]) => cands.reduce<Cand | null>((a, c) => (!a || c.value > a.value || (c.value === a.value && c.when < a.when) ? c : a), null);
  const perMonth = (get: (m: SquadBoardMember) => Record<string, number>) =>
    pick(members.flatMap((m) => Object.entries(get(m)).filter(([, v]) => v > 0).map(([ym, v]) => ({ holderId: m.userId, value: v, when: ym }))));

  const found: Record<RecordId, { c: Cand | null; kind: "date" | "month" }> = {} as never;
  for (const [id, liftId] of Object.entries(RECORD_LIFTS) as [RecordId, string][]) {
    const c = pick(members.flatMap((m) => {
      const b = bigLift(m.stats, liftId)?.bestE1rm;
      return b ? [{ holderId: m.userId, value: b.e1rm, when: b.date }] : [];
    }));
    found[id] = { c, kind: "date" };
  }
  found.big3 = {
    kind: "date",
    c: pick(members.flatMap((m) => {
      const total = strengthOf(m.stats).big3;
      if (total === null) return [];
      const when = BIG3_LIFT_IDS.map((id) => bigLift(m.stats, id)!.bestE1rm!.date).sort().at(-1)!;
      return [{ holderId: m.userId, value: total, when }];
    })),
  };
  found.longestStreak = {
    kind: "date",
    c: pick(members.flatMap((m) => {
      const r = m.stats ? longestStreak(m.stats.weeks, m.today, m.weeklyTarget) : null;
      return r ? [{ holderId: m.userId, value: r.days, when: r.date }] : [];
    })),
  };
  found.monthWorkouts = { kind: "month", c: perMonth((m) => Object.fromEntries(Object.entries(m.stats?.months ?? {}).map(([ym, v]) => [ym, v.workoutDays]))) };
  // Stats built before liftsImproved existed read as 0 until the next rebuild (or backfill).
  found.monthImproved = { kind: "month", c: perMonth((m) => Object.fromEntries(Object.entries(m.stats?.months ?? {}).map(([ym, v]) => [ym, v.liftsImproved ?? 0]))) };
  found.monthSteps = { kind: "month", c: perMonth((m) => input.stepMonths.get(m.userId) ?? {}) };
  found.monthPrJump = {
    kind: "month",
    c: pick(members.flatMap((m) =>
      PR_JUMP_LIFTS.flatMap((id) => {
        const mb = bigLift(m.stats, id)?.monthBests ?? {};
        return Object.keys(mb).flatMap((ym) => {
          const j = liftJump(mb, ym);
          return j ? [{ holderId: m.userId, value: j.kg, when: ym, liftName: liftName(id) }] : [];
        });
      }),
    )),
  };

  return RECORD_IDS.map((id) => {
    const { c, kind } = found[id];
    return {
      id,
      holderId: c?.holderId ?? null,
      value: c?.value ?? 0,
      liftName: c?.liftName ?? null,
      date: c && kind === "date" ? c.when : null,
      month: c && kind === "month" ? c.when : null,
    };
  });
}

/** Monthly averages over synced days, for the Hall of Fame steps record. */
export function stepMonthAverages(days: readonly { date: string; steps: number }[]): Record<string, number> {
  const sums = new Map<string, { t: number; n: number }>();
  for (const d of days) {
    const s = sums.get(monthOfDate(d.date)) ?? { t: 0, n: 0 };
    s.t += d.steps;
    s.n += 1;
    sums.set(monthOfDate(d.date), s);
  }
  return Object.fromEntries([...sums].map(([ym, s]) => [ym, Math.round(s.t / s.n)]));
}
