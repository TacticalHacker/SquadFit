import { z } from "zod";
import { StreakSchema } from "./squad";
import { MinutesSchema } from "../domain/calories";
import { DateSchema } from "../domain/day";
import { GymEntryViewSchema } from "./gym";
import { ClassTypeSchema, FOCUS_AREAS, FocusSchema, IntensitySchema } from "../domain/classes";

/** Feature 041 adds optional `intensity` and `focus` for class activities. */
export const EntryPutSchema = z.object({
  minutes: MinutesSchema.optional(),
  intensity: IntensitySchema.optional(),
  focus: FocusSchema.optional(),
});
export type EntryPut = z.infer<typeof EntryPutSchema>;

const SummarySchema = z.object({ totalMinutes: z.number(), totalCalories: z.number() });

export const WorkoutRowSchema = z.object({
  workoutId: z.string(),
  name: z.string(),
  removed: z.boolean(),
  defaultMinutes: z.number(),
  defaultCalories: z.number(),
  classType: ClassTypeSchema.optional(),
  entry: z
    .object({
      minutes: z.number(),
      calories: z.number(),
      rateMinutes: z.number(),
      rateCalories: z.number(),
      // default: an API deployed before feature 007 omits it (rollout skew).
      aiNote: z.string().nullable().default(null),
      intensity: IntensitySchema.optional(),
      focus: z.array(z.enum(FOCUS_AREAS)).optional(),
    })
    .nullable(),
});

export const DayViewSchema = z.object({
  date: DateSchema,
  today: DateSchema,
  timezone: z.string(),
  editable: z.boolean(),
  rows: z.array(WorkoutRowSchema),
  gym: z.array(GymEntryViewSchema).default([]),
  gymMinutes: z.number().default(0),
  summary: SummarySchema,
  intensityWeek: z.object({ minutes: z.number(), goal: z.number() }).optional(),
});

export const CustomWorkoutSchema = z.object({
  workoutId: z.string(),
  name: z.string(),
  defaultMinutes: z.number(),
  defaultCalories: z.number(),
  classType: ClassTypeSchema.optional(),
});
export const CustomWorkoutResponseSchema = z.object({ workout: CustomWorkoutSchema });
export type CustomWorkoutResponse = z.infer<typeof CustomWorkoutResponseSchema>;

export const SummaryRangeResponseSchema = z.object({
  days: z.array(z.object({ date: DateSchema, totalMinutes: z.number(), totalCalories: z.number() })),
  /** Feature 024: the member's streak in workout days; null without a profile. */
  streak: StreakSchema.nullable().default(null),
});
export type SummaryRangeResponse = z.infer<typeof SummaryRangeResponseSchema>;
