import { z } from "zod";
import { DateSchema } from "../domain/day";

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
});
export type WrappedResponse = z.infer<typeof WrappedResponseSchema>;
