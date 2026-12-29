import { z } from "zod";
import { DateSchema } from "../domain/day";
import { SetEquipmentSchema } from "../domain/equipment";
import { MUSCLE_REGIONS } from "../domain/muscle-map";
import { SQUAD_ROLE_IDS } from "../domain/wrapped-extras";

/**
 * GET /squad/wrapped (feature 038): the year-end story, computed on read. Members other than the caller carry only
 * name, avatar, weekly workout-day counts, place and total: never timezone, username, calories, body weight, kg or
 * volume (FR-051). Roasts are the caller's own, as typed figures; their wording is the web's (plain.ts, FR-020).
 */
const count = z.number().int().nonnegative();
/** 0 = Monday … 6 = Sunday. */
const weekday = z.number().int().min(0).max(6);

export const WrappedWeekSchema = z.strictObject({ start: DateSchema, end: DateSchema });
export type WrappedWeek = z.infer<typeof WrappedWeekSchema>;

export const WrappedRunnerSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  isYou: z.boolean(),
  /** Workout days per period week, oldest first. */
  weekly: z.array(z.number().int().min(0).max(7)),
  place: z.number().int().min(1),
  total: count,
});
export type WrappedRunner = z.infer<typeof WrappedRunnerSchema>;

const WeekdayDaysSchema = z.strictObject({ weekday, days: count });

export const WrappedRoastSchema = z.discriminatedUnion("id", [
  z.strictObject({ id: z.literal("leg-day"), legDays: count, chestBackDays: count, weeks: count }),
  z.strictObject({ id: z.literal("missing-weekday"), weekday, top: z.tuple([WeekdayDaysSchema, WeekdayDaysSchema]) }),
  z.strictObject({ id: z.literal("unticked"), sets: count, days: count }),
  z.strictObject({
    id: z.literal("one-love"),
    name: z.string(),
    days: count,
    gymDays: count,
    next: z.strictObject({ name: z.string(), days: count }).nullable(),
  }),
  z.strictObject({ id: z.literal("night-owl"), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
  z.strictObject({ id: z.literal("ghost-week"), weekStart: DateSchema }),
]);
export type WrappedRoast = z.infer<typeof WrappedRoastSchema>;

/**
 * Feature 046: the squad opener. Counts across the runners only (workout days), plus the biggest raid of the period
 * with the squad's counted total, exactly as the raid card already shows it (constitution VI). No member's own kg.
 */
export const WrappedSquadSchema = z.strictObject({
  runners: count,
  workoutDays: count,
  busiestWeek: z.strictObject({ index: count, days: count }).nullable(),
  busiestMonth: z.strictObject({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), workoutDays: count }).nullable(),
  biggestRaid: z.strictObject({ name: z.string(), totalKg: z.number().nonnegative(), targetKg: z.number().positive(), cleared: z.boolean() }).nullable(),
});
export type WrappedSquad = z.infer<typeof WrappedSquadSchema>;

/** Feature 046: the two runners in the tightest race (ids of runners in `race`). */
export const WrappedRivalrySchema = z.strictObject({ a: z.string(), b: z.string(), gap: count, swaps: count });
export type WrappedRivalry = z.infer<typeof WrappedRivalrySchema>;

/** Feature 046: one role per runner. `value` is days, percent, sessions, PRs, weeks or places; `lift` only for "climber". */
export const WrappedRoleSchema = z.strictObject({
  userId: z.string(),
  role: z.enum(SQUAD_ROLE_IDS),
  value: count,
  lift: z.string().nullable(),
});
export type WrappedRole = z.infer<typeof WrappedRoleSchema>;

/** Feature 046: the caller's own chapter. Never shown to anyone else, never on the share image. */
export const WrappedChapterSchema = z.strictObject({
  prs: count,
  liftsImproved: count,
  biggestLift: z
    .strictObject({ name: z.string(), weightKg: z.number().positive(), reps: z.number().int().min(1), equipment: SetEquipmentSchema.nullable(), oneArm: z.boolean() })
    .nullable(),
  muscles: z.array(z.strictObject({ region: z.enum(MUSCLE_REGIONS), score: z.number().positive() })),
});
export type WrappedChapter = z.infer<typeof WrappedChapterSchema>;

/** Feature 046: the raid live now, else the next scheduled one. */
export const WrappedNextRaidSchema = z.strictObject({
  name: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  targetKg: z.number().positive(),
  live: z.boolean(),
});
export type WrappedNextRaid = z.infer<typeof WrappedNextRaidSchema>;

/**
 * Feature 046: the squad logbook. Each runner's count of logged exercises and activities in the period and their
 * most-logged built-in exercise: activity, never kg or sets (constitution VI).
 */
const NamedCountSchema = z.strictObject({ name: z.string(), count: z.number().int().min(1) });
export const WrappedLogbookSchema = z.strictObject({
  total: count,
  runners: z.array(z.strictObject({ userId: z.string(), entries: count, signature: NamedCountSchema.nullable() })),
  top: NamedCountSchema.nullable(),
});
export type WrappedLogbook = z.infer<typeof WrappedLogbookSchema>;

export const WrappedResponseSchema = z.strictObject({
  year: z.literal(2026),
  /** Served to an admin outside the open window (`?preview=1`). */
  preview: z.boolean(),
  /** `weeks` is empty when nobody has trained. */
  period: z.strictObject({ start: DateSchema, end: DateSchema, weeks: z.array(WrappedWeekSchema) }),
  /** Null with fewer than 2 runners. */
  race: z.strictObject({ runners: z.array(WrappedRunnerSchema).min(2), leadChanges: count }).nullable(),
  you: z.strictObject({ inRace: z.boolean(), hidden: z.boolean(), total: count, place: z.number().int().min(1).nullable() }),
  roasts: z.array(WrappedRoastSchema).max(3),
  // Feature 046. Optional, so a web build that knows these cards still reads an older API, and the other way round.
  squad: WrappedSquadSchema.optional(),
  /** Null with fewer than 2 runners. */
  rivalry: WrappedRivalrySchema.nullable().optional(),
  /** One per runner, in finishing order; empty without a race. */
  roles: z.array(WrappedRoleSchema).optional(),
  /** Null before the caller's first workout. */
  chapter: WrappedChapterSchema.nullable().optional(),
  nextRaid: WrappedNextRaidSchema.nullable().optional(),
  /** Runners only, in finishing order. */
  logbook: WrappedLogbookSchema.optional(),
  /** Admins see "Plan a January raid" when no raid is coming up. */
  canPlanRaid: z.boolean().optional(),
});
export type WrappedResponse = z.infer<typeof WrappedResponseSchema>;
