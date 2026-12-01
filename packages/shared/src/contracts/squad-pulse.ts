import { z } from "zod";
import { RaidSplitSchema } from "./raids";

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
  split: RaidSplitSchema.nullable(),
});
export type PulseRaid = z.infer<typeof PulseRaidSchema>;

export const SquadPulseSchema = z.strictObject({
  members: z.array(PulseMemberSchema),
  you: z.strictObject({ askTrainingNow: z.boolean(), showTrainingNow: z.boolean() }),
  raid: PulseRaidSchema.nullable(),
});
export type SquadPulse = z.infer<typeof SquadPulseSchema>;
