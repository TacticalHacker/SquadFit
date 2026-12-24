import { z } from "zod";
import { BodyWeightSchema, CalorieTargetSchema, DisplayNameSchema, ProteinTargetSchema } from "../domain/profile";
import { isValidTimeZone } from "../domain/timezone";
import { DEFAULT_SQUAD_SETTINGS, SquadSettingsSchema } from "./squad";
import { LeagueBadgesSchema, NO_LEAGUE_BADGES } from "./league";
import { DEFAULT_STEP_SETTINGS, StepSettingsSchema } from "./activity";
import { DailyFastHoursSchema, DEFAULT_FASTING_SETTINGS, FastingPlanSchema, FastingSettingsSchema, WindowTimeSchema } from "../domain/fasting";

export const ProfileInputSchema = z.object({
  displayName: DisplayNameSchema,
  timezone: z.string().refine(isValidTimeZone, "Unknown timezone"),
  dailyCalorieTarget: CalorieTargetSchema,
  dailyProteinTarget: ProteinTargetSchema.nullish(),
  /** Feature 007: null clears it, absent leaves it unchanged. */
  bodyWeightKg: BodyWeightSchema.nullish(),
});
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

export const OwnProfileSchema = z.object({
  displayName: z.string(),
  timezone: z.string(),
  dailyCalorieTarget: z.number(),
  // default: an API deployed before feature 004 omits the field (rollout skew).
  dailyProteinTarget: z.number().nullable().default(null),
  bodyWeightKg: z.number().nullable().default(null),
  /** Feature 010; defaults cover an API deployed before it (rollout skew). */
  squad: SquadSettingsSchema.default(DEFAULT_SQUAD_SETTINGS),
  /** Feature 012; the default covers an API deployed before it. */
  steps: StepSettingsSchema.default(DEFAULT_STEP_SETTINGS),
  avatarUrl: z.string().nullable(),
  joinedAt: z.iso.datetime(),
  /** Feature 013; defaults cover an API deployed before it. */
  targetsConfirmed: z.boolean().default(true),
  targetsPromptDismissed: z.boolean().default(false),
  /** Fasting tracker settings; the default covers an API deployed before it. */
  fasting: FastingSettingsSchema.default(DEFAULT_FASTING_SETTINGS),
});
export type OwnProfile = z.infer<typeof OwnProfileSchema>;

export const MeResponseSchema = z.object({
  username: z.string(),
  /** The caller's own id (links the header avatar to their profile); "" from an API deployed before it. */
  userId: z.string().default(""),
  profile: OwnProfileSchema.nullable(),
  /** Feature 015: the caller's own admin flag (Cognito group); the default covers an API deployed before it. */
  isAdmin: z.boolean().default(false),
  /** Feature 022: unread reaction notifications (header bell). Only GET /me computes it; 0 elsewhere. */
  unreadNotifications: z.number().int().min(0).default(0),
  /** Feature 026: last week's champion and this month's title holders (members visible to the caller). */
  league: LeagueBadgesSchema.default(NO_LEAGUE_BADGES),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

/** Fasting tracker settings (PUT /me/targets `{ fasting }`); the safety note is marked seen by the server. */
export const FastingSettingsInputSchema = z.strictObject({
  enabled: z.boolean(),
  plan: FastingPlanSchema,
  /** The "daily" plan's fasting hours (12–20). Optional: absent keeps the saved value. */
  dailyHours: DailyFastHoursSchema.optional(),
  windowOpensAt: WindowTimeSchema.nullable(),
  showToSquad: z.boolean(),
});
export type FastingSettingsInput = z.infer<typeof FastingSettingsInputSchema>;

/** Manual fast override: start now (or at an earlier `at`, to edit the start) or end the running fast now. */
export const FastActionSchema = z.union([
  z.strictObject({ fast: z.literal("start"), at: z.iso.datetime().optional() }),
  z.strictObject({ fast: z.literal("end") }),
]);
export type FastAction = z.infer<typeof FastActionSchema>;

/**
 * Feature 013: PUT /me/targets. Saving confirms the targets; `dismiss` only hides the prompt. The fasting tracker's
 * settings and manual start/end ride on this route too (the Api stack is at its resource limit).
 */
export const MeTargetsInputSchema = z.union([
  z.strictObject({ dismiss: z.literal(true) }),
  z.strictObject({ dailyCalorieTarget: CalorieTargetSchema, dailyProteinTarget: ProteinTargetSchema.nullable() }),
  z.strictObject({ fasting: FastingSettingsInputSchema }),
  ...FastActionSchema.options,
]);
export type MeTargetsInput = z.infer<typeof MeTargetsInputSchema>;

/** 256×256 WebP, already resized in the browser (research R6). */
export const AvatarUploadSchema = z.object({
  contentType: z.literal("image/webp"),
  dataBase64: z.string().min(1),
});
export type AvatarUpload = z.infer<typeof AvatarUploadSchema>;

/** GET /me/ai-key (feature 043): never the key or its hash. */
export const AiKeyStatusSchema = z.strictObject({
  key: z.strictObject({ createdAt: z.iso.datetime() }).nullable(),
});
export type AiKeyStatus = z.infer<typeof AiKeyStatusSchema>;

/** POST /me/ai-key: the only response that ever carries the key. */
export const AiKeyIssuedSchema = z.strictObject({
  key: z.string().regex(/^sfk_[A-Za-z0-9_-]{43}$/),
  createdAt: z.iso.datetime(),
});
export type AiKeyIssued = z.infer<typeof AiKeyIssuedSchema>;
