import { z } from "zod";
import { RaidSplitSchema } from "./raids";
import { StreakSchema } from "./squad";
import { PulseLeagueSchema } from "./league";
import { PulseProgramSchema } from "./program";

/**
 * GET /squad/pulse (feature 023): the Workouts squad strip. Members come in strip order; save times are used for that
 * order only and never sent (constitution VI 2.9.0). Never timezone, username, calories, body weight or targets.
 */
export const PulseMemberSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  isYou: z.boolean(),
  trainedToday: z.boolean(),
  trainingNow: z.boolean(),
  /** Current streak in workout days (feature 024, already on profiles). 0 from an API deployed before it. */
  streakDays: z.number().int().nonnegative().default(0),
  /** Opt-in "Show squad I'm fasting today": the plan was reached today. Never hours or streaks. */
  fastingToday: z.boolean().default(false),
});
export type PulseMember = z.infer<typeof PulseMemberSchema>;

export const PulseRaidSchema = z.strictObject({
  raidId: z.string(),
  name: z.string(),
  targetKg: z.number(),
  totalKg: z.number(),
  todayKg: z.number(),
  targetTodayKg: z.number(),
  todayDone: z.boolean(),
  daysLeft: z.number().int(),
  /** Share of the raid's time passed (0–1): the pace tick. Default covers an API deployed before it. */
  pace: z.number().nullable().default(null),
  split: RaidSplitSchema.nullable(),
});
export type PulseRaid = z.infer<typeof PulseRaidSchema>;

export const SquadPulseSchema = z.strictObject({
  members: z.array(PulseMemberSchema),
  you: z.strictObject({ askTrainingNow: z.boolean(), showTrainingNow: z.boolean(), streak: StreakSchema.optional() }),
  raid: PulseRaidSchema.nullable(),
  /** Feature 026: the league line under "x of N trained today". Null from an API deployed before it. */
  league: PulseLeagueSchema.nullable().default(null),
  /** Feature 027: the caller's own program line (or the upcoming teaser). */
  program: PulseProgramSchema.default(null),
  /** Feature 038: SquadFit Wrapped is open (squad timezone). False from an API deployed before it. */
  wrappedOpen: z.boolean().default(false),
});
export type SquadPulse = z.infer<typeof SquadPulseSchema>;
