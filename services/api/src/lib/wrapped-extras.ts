import {
  ClosestRivalry,
  MemberYear,
  SquadLogbook,
  SquadRoles,
  SquadTogether,
  WrappedRaids,
  YourChapter,
  raidTotal,
  type ChapterEntry,
  type Race,
  type SquadStats,
  type WrappedPeriod,
  type WrappedResponse,
} from "@calci/shared";
import type { RaidRepo } from "./raid-repo";

/** Reads one member's entries in a date range (their own partition); `WorkoutRepo.listEntriesInRange` in production. */
export interface EntryReader {
  listEntriesInRange(userId: string, from: string, to: string): Promise<readonly ChapterEntry[]>;
}

export interface WrappedExtrasInput {
  period: WrappedPeriod;
  race: Race;
  stats: ReadonlyMap<string, SquadStats>;
  /** Weekly workout-day target per runner (their own setting), for the streak. */
  weeklyTargetOf: (userId: string) => number;
  callerId: string;
  /** The caller's own entries in the period (already read for the roasts); empty before their first workout. */
  callerEntries: readonly ChapterEntry[];
  callerTrained: boolean;
  isAdmin: boolean;
  now: Date;
  squadId: string;
}

export type WrappedExtras = Pick<WrappedResponse, "squad" | "rivalry" | "roles" | "chapter" | "nextRaid" | "canPlanRaid" | "logbook">;

/**
 * Feature 046: the extra Wrapped cards, built from what GET /squad/wrapped already read plus the squad's raids.
 * Squad cards carry runners only (members visible on the leaderboard) and no member's kg (constitution VI); the
 * chapter is the caller's own. The logbook reads each runner's entries (one query per runner, the caller's reused).
 * The repos come in through the constructor so tests can pass fakes.
 */
export class WrappedExtrasBuilder {
  constructor(
    private readonly raids: RaidRepo,
    private readonly workouts: EntryReader,
  ) {}

  async build(input: WrappedExtrasInput): Promise<WrappedExtras> {
    const { period, race, stats, callerId } = input;
    const runners = race.runners.filter((r) => r.total > 0);

    const allRaids = await this.raids.listRaids(input.squadId);
    const raids = new WrappedRaids(allRaids, input.now);
    const totals = new Map(
      await Promise.all(
        raids.candidates(period).map(async (r) => [r.raidId, raidTotal((await this.raids.listContributions(r.raidId)).map((c) => c.rawKg), r)] as const),
      ),
    );

    const fromRace = SquadRoles.raceFacts(race);
    const roles =
      runners.length >= 2
        ? new SquadRoles(
            runners.map((r) => {
              const year = new MemberYear(stats.get(r.userId), period, input.weeklyTargetOf(r.userId));
              return {
                userId: r.userId,
                streakDays: year.streakDays(),
                jump: year.strengthJump(),
                liftsImproved: year.liftsImproved(),
                prs: year.prs(),
                workoutDays: r.total,
                weeksLed: fromRace.get(r.userId)?.weeksLed ?? 0,
                placesClimbed: fromRace.get(r.userId)?.placesClimbed ?? 0,
              };
            }),
          ).assign()
        : [];

    const logbook = new SquadLogbook(
      await Promise.all(
        runners.map(async (r) => ({
          userId: r.userId,
          entries: r.userId === callerId && input.callerTrained ? input.callerEntries : await this.workouts.listEntriesInRange(r.userId, period.start, period.end),
        })),
      ),
      period,
    ).build();

    const together = new SquadTogether({ period, race, stats: runners.map((r) => stats.get(r.userId)) });
    const nextRaid = raids.next();
    return {
      squad: {
        runners: runners.length,
        workoutDays: together.workoutDays(),
        busiestWeek: together.busiestWeek(),
        busiestMonth: together.busiestMonth(),
        biggestRaid: raids.biggest(period, totals),
      },
      rivalry: runners.length >= 2 ? new ClosestRivalry(race).pick() : null,
      roles,
      chapter: input.callerTrained
        ? new YourChapter(new MemberYear(stats.get(callerId), period, input.weeklyTargetOf(callerId)), input.callerEntries, period).build()
        : null,
      nextRaid,
      canPlanRaid: input.isAdmin && nextRaid === null,
      logbook,
    };
  }
}
