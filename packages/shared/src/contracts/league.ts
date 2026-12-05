import { z } from "zod";
import { DateSchema } from "../domain/day";
import { POINT_TYPES, TITLE_IDS } from "../domain/league";
import { SquadMemberSchema } from "./squad";

/**
 * Feature 026 API shapes (specs/026-weekly-squad-league/contracts/api.md). People are only ever `SquadMemberSchema`;
 * nothing here carries kg, volume, body weight, calories, timezone or username (constitution VI 2.10.0).
 */
export const PointTypeSchema = z.enum(POINT_TYPES);
export const TitleIdSchema = z.enum(TITLE_IDS);

export const BreakdownSchema = z.array(z.strictObject({ type: PointTypeSchema, count: z.number().int().min(1), points: z.number().int() }));
export type Breakdown = z.infer<typeof BreakdownSchema>;

export const LeagueRowSchema = z.strictObject({
  member: SquadMemberSchema,
  rank: z.number().int().min(1),
  points: z.number().int().min(1),
  movement: z.number().int().nullable(),
  breakdown: BreakdownSchema,
  titles: z.array(TitleIdSchema),
  champion: z.boolean(),
});
export type LeagueRow = z.infer<typeof LeagueRowSchema>;

export const PathStepSchema = z.strictObject({
  type: z.enum(["workout_day", "pr", "steps_day", "protein_day"]),
  count: z.number().int().min(1),
  points: z.number().int(),
});

export const RivalSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("catch"), member: SquadMemberSchema, gap: z.number().int().min(0), path: z.array(PathStepSchema).nullable() }),
  z.strictObject({ mode: z.literal("lead"), member: SquadMemberSchema, gap: z.number().int().min(0) }),
]);
export type Rival = z.infer<typeof RivalSchema>;

const PodiumRowSchema = z.strictObject({ member: SquadMemberSchema, rank: z.number().int().min(1), points: z.number().int() });

export const TitleRaceRowSchema = z.strictObject({
  title: TitleIdSchema,
  leader: z.strictObject({ member: SquadMemberSchema, value: z.number() }),
  runnerUp: z.strictObject({ member: SquadMemberSchema, value: z.number() }),
});
export type TitleRaceRow = z.infer<typeof TitleRaceRowSchema>;

export const LeagueResponseSchema = z.strictObject({
  viewer: z.strictObject({ hidden: z.boolean(), nutritionPrompt: z.boolean(), targetsPrompt: z.boolean() }),
  week: z.strictObject({ start: DateSchema, end: DateSchema, endsAt: z.iso.datetime() }),
  rows: z.array(LeagueRowSchema),
  notStarted: z.array(SquadMemberSchema),
  you: z.strictObject({
    rank: z.number().int().nullable(),
    points: z.number().int().min(0),
    breakdown: BreakdownSchema,
    gap: z.strictObject({ name: z.string(), points: z.number().int().min(0), direction: z.enum(["behind", "ahead"]) }).nullable(),
  }),
  rival: RivalSchema.nullable(),
  joinPrompt: z.boolean(),
  lastPodium: z.strictObject({ weekStart: DateSchema, rows: z.array(PodiumRowSchema) }).nullable(),
  titleRace: z.array(TitleRaceRowSchema),
  month: z.string().regex(/^\d{4}-\d{2}$/),
});
export type LeagueResponse = z.infer<typeof LeagueResponseSchema>;

/** `?week=` : a closed week. `member: null` = former member. */
export const LeagueWeekResponseSchema = z.strictObject({
  week: z.strictObject({ start: DateSchema, end: DateSchema }),
  frozen: z.boolean(),
  rows: z.array(z.strictObject({ member: SquadMemberSchema.nullable(), rank: z.number().int().min(1), points: z.number().int(), champion: z.boolean() })),
  you: z.strictObject({ rank: z.number().int().nullable(), points: z.number().int().min(0), breakdown: BreakdownSchema }),
});
export type LeagueWeekResponse = z.infer<typeof LeagueWeekResponseSchema>;

/** `?history=1` : closed weeks, newest first. */
export const LeagueHistorySchema = z.strictObject({
  weeks: z.array(
    z.strictObject({
      weekStart: DateSchema,
      champion: SquadMemberSchema.nullable(),
      noWinner: z.boolean(),
      yourRank: z.number().int().nullable(),
    }),
  ),
});
export type LeagueHistory = z.infer<typeof LeagueHistorySchema>;

/** GET /me: who wears the crown and which titles each visible member holds this month. */
export const LeagueBadgesSchema = z.strictObject({
  championId: z.string().nullable(),
  titles: z.array(z.strictObject({ userId: z.string(), titles: z.array(TitleIdSchema) })),
});
export type LeagueBadges = z.infer<typeof LeagueBadgesSchema>;
export const NO_LEAGUE_BADGES: LeagueBadges = { championId: null, titles: [] };

/** GET /squad/pulse: the Workouts strip line. `rank: null` = not started this week (or hidden). */
export const PulseLeagueSchema = z.strictObject({
  rank: z.number().int().nullable(),
  points: z.number().int().min(0),
  above: z.strictObject({ name: z.string(), gap: z.number().int().min(0) }).nullable(),
  leadOver: z.strictObject({ name: z.string(), gap: z.number().int().min(0) }).nullable(),
});
export type PulseLeague = z.infer<typeof PulseLeagueSchema>;

/** The caller's own change from one save (toast). */
export const LeagueSaveSchema = z.strictObject({ added: z.number().int(), rank: z.number().int().nullable(), rankChanged: z.boolean() });
export type LeagueSave = z.infer<typeof LeagueSaveSchema>;
