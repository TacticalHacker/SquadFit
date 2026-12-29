import { e1rm } from "./pr";
import type { MuscleGroup } from "./gym";
import { MUSCLE_MAP, MUSCLE_REGIONS, dayMuscleLoad, type MuscleRegion } from "./muscle-map";
import { isInProgress, raidStatus, type Raid } from "./raid";
import { isWorkoutEntry, longestStreak, type SquadEntry, type SquadStats } from "./squad";
import type { SetEquipment } from "./equipment";
import type { Race, WrappedPeriod } from "./wrapped";

/**
 * Feature 046: the extra Wrapped 2026 cards (squad opener, closest rivalry, squad roles, your chapter, next raid).
 * Pure and computed on read, like the rest of Wrapped (feature 038). Squad cards use only figures other members may
 * already see (constitution VI): workout days, streaks, PR and "lifts improved" counts, and a strength change as a
 * percentage on a built-in lift. Never kg, volume or body weight for anyone but the caller, and the squad's summed raid
 * volume only as the raid itself shows it. The caller's chapter (their own PRs, biggest lift and muscle map) is theirs
 * alone and never goes on the share image.
 */

/** "YYYY-MM-DD" in the period, both ends included. */
class PeriodDates {
  constructor(private readonly period: Pick<WrappedPeriod, "start" | "end">) {}

  has(date: string): boolean {
    return this.period.start <= date && date <= this.period.end;
  }

  /** "YYYY-MM" months the period touches, oldest first. */
  months(): string[] {
    const out: string[] = [];
    for (let m = this.period.start.slice(0, 7); m <= this.period.end.slice(0, 7); m = PeriodDates.nextMonth(m)) out.push(m);
    return out;
  }

  private static nextMonth(month: string): string {
    const [y, m] = month.split("-").map(Number) as [number, number];
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
}

// ---------------------------------------------------------------- one member's year, from their squad stats

export interface StrengthJump {
  /** Whole percent, ≥ 1. */
  pct: number;
  /** A built-in lift's name (members' own exercise names are never shown to others). */
  lift: string;
}

/**
 * What a member's stored squad stats say about the period: their best streak, PR days, sessions that beat the last
 * one, and their biggest strength change. Reads only the stats item, so it costs nothing beyond the race's own read.
 */
export class MemberYear {
  private readonly dates: PeriodDates;

  constructor(
    private readonly stats: SquadStats | undefined,
    period: Pick<WrappedPeriod, "start" | "end">,
    private readonly weeklyTarget: number,
  ) {
    this.dates = new PeriodDates(period);
    this.end = period.end;
  }

  private readonly end: string;

  /** The longest run of workout days in weeks that met their target, as of the period's last day. */
  streakDays(): number {
    if (!this.stats) return 0;
    return longestStreak(this.stats.weeks, this.end, this.weeklyTarget)?.days ?? 0;
  }

  /** PR days in the period, across every lift (a first log is a baseline, never a PR). */
  prs(): number {
    return this.lifts().reduce((n, lift) => n + lift.prDays.filter((d) => this.dates.has(d.date)).length, 0);
  }

  /** Strength sessions in the period whose top set beat the previous session of that exercise. */
  liftsImproved(): number {
    return this.lifts().reduce((n, lift) => n + (lift.improvedDays ?? []).filter((d) => this.dates.has(d)).length, 0);
  }

  /**
   * The biggest rise in estimated max on one built-in lift: the best session in the period against the first one,
   * as a whole percent. Needs at least two sessions of that lift in the period; null when nothing rose.
   */
  strengthJump(): StrengthJump | null {
    let best: StrengthJump | null = null;
    for (const lift of this.lifts()) {
      if (!lift.builtIn) continue;
      const days = Object.entries(lift.dayBests)
        .filter(([date, set]) => this.dates.has(date) && set.e1rm > 0)
        .sort(([a], [b]) => a.localeCompare(b));
      if (days.length < 2) continue;
      const first = days[0]![1].e1rm;
      const top = Math.max(...days.slice(1).map(([, set]) => set.e1rm));
      const pct = Math.floor(((top - first) / first) * 100);
      if (pct >= 1 && (!best || pct > best.pct)) best = { pct, lift: lift.name };
    }
    return best;
  }

  private lifts() {
    return Object.values(this.stats?.lifts ?? {});
  }
}

// ---------------------------------------------------------------- squad roles

export const SQUAD_ROLE_IDS = ["anchor", "climber", "improver", "pr-hunter", "workhorse", "front-runner", "comeback", "regular"] as const;
export type SquadRoleId = (typeof SQUAD_ROLE_IDS)[number];

export interface RoleFacts {
  userId: string;
  streakDays: number;
  jump: StrengthJump | null;
  liftsImproved: number;
  prs: number;
  workoutDays: number;
  /** Weeks they led the race alone or jointly. */
  weeksLed: number;
  /** Places gained from week 1 to the finish (0 when they didn't move up). */
  placesClimbed: number;
}

export interface SquadRole {
  userId: string;
  role: SquadRoleId;
  /** The figure behind the role: days, percent, sessions, PRs, weeks or places. */
  value: number;
  /** The lift, for "climber" only. */
  lift: string | null;
}

/**
 * Every runner gets one role, and every role but "regular" goes to one runner. Roles are handed out in a fixed order,
 * each to the best runner who has none yet (ties go to whoever comes first in the finishing order), so nobody is
 * ranked last: the runners left over are "regular", with their workout days.
 */
export class SquadRoles {
  /** Role, how to score it, and the figure it shows. A score of 0 means the role can't go to that runner. */
  private static readonly ORDER: readonly { role: Exclude<SquadRoleId, "regular">; score: (f: RoleFacts) => number }[] = [
    { role: "anchor", score: (f) => f.streakDays },
    { role: "climber", score: (f) => f.jump?.pct ?? 0 },
    { role: "improver", score: (f) => f.liftsImproved },
    { role: "pr-hunter", score: (f) => f.prs },
    { role: "workhorse", score: (f) => f.workoutDays },
    { role: "front-runner", score: (f) => f.weeksLed },
    { role: "comeback", score: (f) => f.placesClimbed },
  ];

  /** `facts` in finishing order. */
  constructor(private readonly facts: readonly RoleFacts[]) {}

  assign(): SquadRole[] {
    const given = new Map<string, SquadRole>();
    for (const { role, score } of SquadRoles.ORDER) {
      let pick: RoleFacts | null = null;
      for (const f of this.facts) {
        if (given.has(f.userId) || score(f) <= 0) continue;
        if (!pick || score(f) > score(pick)) pick = f;
      }
      if (pick) given.set(pick.userId, { userId: pick.userId, role, value: score(pick), lift: role === "climber" ? pick.jump!.lift : null });
    }
    return this.facts.map((f) => given.get(f.userId) ?? { userId: f.userId, role: "regular", value: f.workoutDays, lift: null });
  }

  /** Weeks each runner was among the race leaders, and places climbed from week 1 to the end. */
  static raceFacts(race: Race): Map<string, { weeksLed: number; placesClimbed: number }> {
    const first = race.weeks[0];
    return new Map(
      race.runners.map((r) => [
        r.userId,
        {
          weeksLed: race.weeks.filter((w) => w.leaders.includes(r.userId)).length,
          placesClimbed: first ? Math.max(0, (first.places[r.userId] ?? r.place) - r.place) : 0,
        },
      ]),
    );
  }
}

// ---------------------------------------------------------------- closest rivalry

export interface Rivalry {
  /** Ahead (or level) at the finish first. */
  a: string;
  b: string;
  /** Workout days between them at the finish. */
  gap: number;
  /** Weeks where the one in front changed. */
  swaps: number;
}

/**
 * The tightest pair of neighbours in the final standings: the smallest finishing gap, then the most swaps, then the
 * pair nearest the top. Needs two runners with at least one workout day each.
 */
export class ClosestRivalry {
  constructor(private readonly race: Race) {}

  pick(): Rivalry | null {
    const order = this.race.runners;
    let best: Rivalry | null = null;
    for (let i = 0; i + 1 < order.length; i++) {
      const a = order[i]!;
      const b = order[i + 1]!;
      if (a.total === 0 || b.total === 0) continue;
      const pair: Rivalry = { a: a.userId, b: b.userId, gap: a.total - b.total, swaps: this.swaps(a.userId, b.userId) };
      if (!best || pair.gap < best.gap || (pair.gap === best.gap && pair.swaps > best.swaps)) best = pair;
    }
    return best;
  }

  private swaps(a: string, b: string): number {
    let ahead = 0;
    let swaps = 0;
    for (const week of this.race.weeks) {
      const diff = Math.sign((week.totals[a] ?? 0) - (week.totals[b] ?? 0));
      if (diff !== 0 && ahead !== 0 && diff !== ahead) swaps++;
      if (diff !== 0) ahead = diff;
    }
    return swaps;
  }
}

// ---------------------------------------------------------------- squad opener

export interface SquadTogetherInput {
  period: WrappedPeriod;
  race: Race;
  /** The runners' stats (members visible on the leaderboard). */
  stats: readonly (SquadStats | undefined)[];
}

/** The squad's year as one number: workout days together, and the busiest week and month. Counts only. */
export class SquadTogether {
  constructor(private readonly input: SquadTogetherInput) {}

  workoutDays(): number {
    return this.input.race.runners.reduce((n, r) => n + r.total, 0);
  }

  /** The week with the most workout days across the squad (earliest on a tie); null when nobody trained. */
  busiestWeek(): { index: number; days: number } | null {
    let best: { index: number; days: number } | null = null;
    this.input.period.weeks.forEach((_, index) => {
      const days = this.input.race.runners.reduce((n, r) => n + (r.weekly[index] ?? 0), 0);
      if (days > 0 && (!best || days > best.days)) best = { index, days };
    });
    return best;
  }

  /** The calendar month with the most workout days across the squad, from each member's own month records. */
  busiestMonth(): { month: string; workoutDays: number } | null {
    let best: { month: string; workoutDays: number } | null = null;
    for (const month of new PeriodDates(this.input.period).months()) {
      const workoutDays = this.input.stats.reduce((n, s) => n + (s?.months[month]?.workoutDays ?? 0), 0);
      if (workoutDays > 0 && (!best || workoutDays > best.workoutDays)) best = { month, workoutDays };
    }
    return best;
  }
}

// ---------------------------------------------------------------- raids

export interface RaidOfYear {
  name: string;
  /** The squad's counted total, as the raid itself shows it. */
  totalKg: number;
  targetKg: number;
  cleared: boolean;
}

export interface NextRaid {
  name: string;
  startsAt: string;
  endsAt: string;
  targetKg: number;
  live: boolean;
}

/** The raid cards: the biggest raid of the period, and the one live or coming up next. */
export class WrappedRaids {
  constructor(
    private readonly raids: readonly Raid[],
    private readonly now: Date,
  ) {}

  /**
   * The raid with the biggest counted total that started in the period (live, won or ended; never a draft or a
   * cancelled one). `totals` holds each raid's total summed from its contributions.
   */
  biggest(period: Pick<WrappedPeriod, "start" | "end">, totals: ReadonlyMap<string, number>): RaidOfYear | null {
    const dates = new PeriodDates(period);
    let best: RaidOfYear | null = null;
    for (const r of this.raids) {
      const status = raidStatus(r, this.now);
      if (status !== "live" && status !== "won" && status !== "ended") continue;
      if (!dates.has(r.startsAt.slice(0, 10))) continue;
      const totalKg = totals.get(r.raidId) ?? 0;
      if (totalKg > 0 && (!best || totalKg > best.totalKg)) best = { name: r.name, totalKg, targetKg: r.targetKg, cleared: status === "won" };
    }
    return best;
  }

  /** Raids worth summing for `biggest` (saves reading contributions of raids that can't count). */
  candidates(period: Pick<WrappedPeriod, "start" | "end">): Raid[] {
    const dates = new PeriodDates(period);
    return this.raids.filter((r) => ["live", "won", "ended"].includes(raidStatus(r, this.now)) && dates.has(r.startsAt.slice(0, 10)));
  }

  /** The raid live now, else the next scheduled one; null when there is neither. */
  next(): NextRaid | null {
    const live = this.raids.find((r) => isInProgress(r, this.now));
    const upcoming = this.raids
      .filter((r) => raidStatus(r, this.now) === "scheduled")
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    const r = live ?? upcoming;
    return r ? { name: r.name, startsAt: r.startsAt, endsAt: r.endsAt, targetKg: r.targetKg, live: r === live } : null;
  }
}

// ---------------------------------------------------------------- your chapter (the caller only)

export type ChapterEntry = SquadEntry & { muscleGroup?: MuscleGroup };

export interface BiggestLift {
  name: string;
  weightKg: number;
  reps: number;
  equipment: SetEquipment | null;
  oneArm: boolean;
}

export interface YourChapterView {
  prs: number;
  liftsImproved: number;
  biggestLift: BiggestLift | null;
  /** Worked regions over the period, highest first: sets aimed at it count 1, sets that also use it count 0.5. */
  muscles: { region: MuscleRegion; score: number }[];
}

/** The caller's own year: PRs, sessions that beat the last one, their heaviest logged set and the muscles they trained. */
export class YourChapter {
  private readonly dates: PeriodDates;

  constructor(
    private readonly year: MemberYear,
    private readonly entries: readonly ChapterEntry[],
    period: Pick<WrappedPeriod, "start" | "end">,
  ) {
    this.dates = new PeriodDates(period);
  }

  build(): YourChapterView {
    return { prs: this.year.prs(), liftsImproved: this.year.liftsImproved(), biggestLift: this.biggestLift(), muscles: this.muscles() };
  }

  /** The heaviest ticked set with at least one rep; more reps wins a tie, then the estimated max. */
  private biggestLift(): BiggestLift | null {
    let best: (BiggestLift & { e1rm: number }) | null = null;
    for (const e of this.strength()) {
      for (const s of e.sets ?? []) {
        if (!s.completed || s.reps < 1 || s.weightKg <= 0) continue;
        const est = e1rm(s.weightKg, s.reps) ?? 0;
        const better = !best || s.weightKg > best.weightKg || (s.weightKg === best.weightKg && (s.reps > best.reps || est > best.e1rm));
        if (better) best = { name: e.name, weightKg: s.weightKg, reps: s.reps, equipment: s.equipment ?? null, oneArm: s.oneArm ?? false, e1rm: est };
      }
    }
    if (!best) return null;
    const { e1rm: _, ...lift } = best;
    return lift;
  }

  private muscles(): YourChapterView["muscles"] {
    // Built-ins map by id; a member's own exercise maps by its muscle group, and is left out without one.
    const mapped = this.strength().filter((e) => MUSCLE_MAP[e.workoutId] !== undefined || e.muscleGroup !== undefined);
    const load = dayMuscleLoad(
      mapped.map((e) => ({ exerciseId: e.workoutId, muscleGroup: e.muscleGroup ?? "core", exerciseKind: "strength" as const, sets: e.sets as never })),
    );
    return MUSCLE_REGIONS.filter((r) => load[r].score > 0)
      .map((region) => ({ region, score: load[region].score }))
      .sort((a, b) => b.score - a.score);
  }

  private strength(): ChapterEntry[] {
    return this.entries.filter((e) => e.kind === "gym" && e.exerciseKind === "strength" && this.dates.has(e.date));
  }
}

// ---------------------------------------------------------------- the squad logbook

export interface LogbookRunner {
  userId: string;
  /** Workout entries in the period: each exercise or activity logged on a day (a strength exercise needs a ticked set). */
  entries: number;
  /** Their most-logged built-in exercise, or null (members' own exercise names are never shown to others). */
  signature: { name: string; count: number } | null;
}

export interface LogbookView {
  total: number;
  runners: LogbookRunner[];
  /** The squad's most-logged built-in exercise. */
  top: { name: string; count: number } | null;
}

/**
 * Every exercise and activity each runner logged in the period, for the logbook card. Counts and built-in exercise
 * names only: activity the squad can already see on profiles and the feed (constitution VI), never kg or sets.
 */
export class SquadLogbook {
  /** `entriesOf` in finishing order: each runner's own entries (read from their partition). */
  constructor(
    private readonly runners: readonly { userId: string; entries: readonly SquadEntry[] }[],
    period: Pick<WrappedPeriod, "start" | "end">,
  ) {
    this.dates = new PeriodDates(period);
  }

  private readonly dates: PeriodDates;

  build(): LogbookView {
    const squad = new Map<string, { name: string; count: number }>();
    const runners = this.runners.map(({ userId, entries }) => {
      const logged = entries.filter((e) => this.dates.has(e.date) && isWorkoutEntry(e));
      const mine = new Map<string, { name: string; count: number }>();
      for (const e of logged) {
        if (!SquadLogbook.builtIn(e)) continue;
        for (const tally of [mine, squad]) {
          const t = tally.get(e.workoutId) ?? { name: e.name, count: 0 };
          t.count++;
          tally.set(e.workoutId, t);
        }
      }
      return { userId, entries: logged.length, signature: SquadLogbook.most(mine) };
    });
    return { total: runners.reduce((n, r) => n + r.entries, 0), runners, top: SquadLogbook.most(squad) };
  }

  /** Built-in and admin catalog exercises (`gx-` ids); never a member's own exercise or activity. */
  private static builtIn(e: SquadEntry): boolean {
    return e.kind === "gym" && e.workoutId.startsWith("gx-");
  }

  /** The highest count; a tie goes to the name first in the alphabet. */
  private static most(tally: ReadonlyMap<string, { name: string; count: number }>): { name: string; count: number } | null {
    let best: { name: string; count: number } | null = null;
    for (const t of tally.values()) if (!best || t.count > best.count || (t.count === best.count && t.name < best.name)) best = { ...t };
    return best;
  }
}
