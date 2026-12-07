import { z } from "zod";
import { DateSchema } from "../domain/day";
import { PROGRAM_LIMITS as L } from "../domain/program";
import { SquadMemberSchema } from "./squad";

/**
 * Feature 027: squad programs. See specs/027-squad-programs/contracts/api.md. Every response is strict: other
 * members' rows never carry a goal, weight, food or calories (constitution VI 2.11.0).
 */

export const CheckIdSchema = z.enum(["meals", "moved", "protein", "steps"]);
export const ProgramStatusSchema = z.enum(["draft", "upcoming", "live", "settling", "ended", "cancelled"]);

export const ProgramChecksSchema = z
  .strictObject({
    meals: z.strictObject({ min: z.number().int().min(L.mealsMin).max(L.mealsMax) }).optional(),
    moved: z.literal(true).optional(),
    protein: z.literal(true).optional(),
    steps: z.strictObject({ min: z.number().int().min(L.stepsMin).max(L.stepsMax) }).optional(),
  })
  .refine((c) => Object.values(c).some((v) => v !== undefined), { message: "Choose at least one check" });

const kgMessage = `Goal must be ${L.goalKgMin}–${L.goalKgMax} kg in 0.5 kg steps`;
export const ProgramGoalSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("lose"),
    kg: z.number().min(L.goalKgMin, kgMessage).max(L.goalKgMax, kgMessage).refine((n) => Number.isInteger(n * 2), kgMessage),
  }),
  z.strictObject({ type: z.literal("protein") }),
  z.strictObject({ type: z.literal("habit") }),
]);

export const ProgramTargetsSchema = z.strictObject({
  dailyCalorieTarget: z.number().int().min(1000).max(5000),
  dailyProteinTarget: z.number().int().min(20).max(400),
});
export const ProgramSectionSchema = z.strictObject({
  title: z.string().trim().min(1).max(L.sectionTitleMax),
  body: z.string().trim().min(1).max(L.sectionBodyMax),
});

export const ProgramInfoSchema = z.strictObject({
  programId: z.string(),
  name: z.string(),
  pitch: z.string(),
  startDate: DateSchema,
  lengthDays: z.number().int(),
  endDate: DateSchema,
  status: ProgramStatusSchema,
  checks: ProgramChecksSchema,
  clearDays: z.number().int(),
  sections: z.array(ProgramSectionSchema),
  weekFocus: z.array(z.string()),
  suggestedTargets: ProgramTargetsSchema.nullable(),
  joinUntil: DateSchema,
  /** Squad-today program day while live, else null. */
  day: z.number().int().nullable(),
});
export type ProgramInfo = z.infer<typeof ProgramInfoSchema>;

/** Visible members only, join order; never a goal, weight, food or calories. */
export const ProgramMemberRowSchema = z.strictObject({
  member: SquadMemberSchema,
  countedDays: z.number().int().min(0),
  todayCounted: z.boolean(),
  cleared: z.boolean(),
});

export const WeekSummarySchema = z.strictObject({
  week: z.number().int(),
  from: DateSchema,
  to: DateSchema,
  counted: z.number().int(),
  days: z.number().int(),
  liftsImproved: z.number().int(),
  proteinDays: z.number().int().nullable(),
  weightChangeKg: z.number().nullable(),
  hint: z.enum(["quick_loss", "recovery"]).nullable(),
});

export const ProgramTodaySchema = z.strictObject({
  date: DateSchema,
  counts: z.boolean(),
  open: z.array(CheckIdSchema),
  mealsNeeded: z.number().int().min(0),
  /** Program day of `date` for this member. */
  day: z.number().int(),
  /** The previous day in the member's window didn't count ("Welcome back"). */
  afterGap: z.boolean(),
});

export const ProgramYouSchema = z.strictObject({
  joined: z.boolean(),
  canJoin: z.boolean(),
  joinBlockedBy: z.enum(["closed", "in_other_program"]).nullable(),
  goal: ProgramGoalSchema.nullable(),
  joinDate: DateSchema.nullable(),
  windowDays: z.number().int(),
  target: z.number().int(),
  countedDays: z.number().int(),
  counted: z.array(DateSchema),
  today: ProgramTodaySchema.nullable(),
  milestones: z.strictObject({ d7: DateSchema.nullable(), d14: DateSchema.nullable() }),
  clearedAt: DateSchema.nullable(),
  goalProgress: z.strictObject({ type: z.literal("lose"), kg: z.number(), changeKg: z.number().nullable() }).nullable(),
  weeks: z.array(WeekSummarySchema),
  final: z.boolean(),
  proteinTargetConfirmed: z.boolean(),
});
export type ProgramYou = z.infer<typeof ProgramYouSchema>;

export const ProgramCardResponseSchema = z.strictObject({
  program: ProgramInfoSchema.nullable(),
  squad: z
    .strictObject({
      /** Counts include hidden members (never named). */
      joined: z.number().int().min(0),
      showedUpToday: z.number().int().min(0),
      members: z.array(ProgramMemberRowSchema),
    })
    .nullable(),
  you: ProgramYouSchema.nullable(),
});
export type ProgramCardResponse = z.infer<typeof ProgramCardResponseSchema>;

/** Body of PUT /me/program. */
export const ProgramMeRequestSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("join"),
    programId: z.string().min(1).max(40),
    goal: ProgramGoalSchema,
    targets: ProgramTargetsSchema.optional(),
    useSuggestedTargets: z.boolean().optional(),
  }),
  z.strictObject({ action: z.literal("goal"), programId: z.string().min(1).max(40), goal: ProgramGoalSchema, targets: ProgramTargetsSchema.optional() }),
  z.strictObject({ action: z.literal("leave"), programId: z.string().min(1).max(40) }),
]);
export type ProgramMeRequest = z.infer<typeof ProgramMeRequestSchema>;

/** The admin form (POST /admin/programs, and `edit`). */
export const ProgramInputSchema = z.strictObject({
  name: z.string().trim().min(1, `Name must be 1–${L.nameMax} characters`).max(L.nameMax, `Name must be 1–${L.nameMax} characters`),
  pitch: z.string().trim().max(L.pitchMax),
  startDate: DateSchema,
  lengthDays: z.number().int().min(L.minDays).max(L.maxDays),
  checks: ProgramChecksSchema,
  clearDays: z.number().int().min(1),
  sections: z.array(ProgramSectionSchema).min(1).max(L.maxSections),
  weekFocus: z.array(z.string().trim().max(L.weekFocusMax)).max(9),
  suggestedTargets: ProgramTargetsSchema.nullable().optional(),
});
export type ProgramInput = z.infer<typeof ProgramInputSchema>;

export const AdminProgramActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("edit"), expectedUpdatedAt: z.string().min(1), input: ProgramInputSchema }),
  z.strictObject({ action: z.literal("publish"), expectedUpdatedAt: z.string().min(1) }),
  z.strictObject({ action: z.literal("cancel"), expectedUpdatedAt: z.string().min(1) }),
  z.strictObject({ action: z.literal("delete"), expectedUpdatedAt: z.string().min(1) }),
]);
export type AdminProgramAction = z.infer<typeof AdminProgramActionSchema>;

export const AdminProgramSchema = ProgramInfoSchema.extend({
  publishedAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  updatedAt: z.string(),
  joined: z.number().int().min(0),
});
export type AdminProgram = z.infer<typeof AdminProgramSchema>;
export const AdminProgramListSchema = z.strictObject({ programs: z.array(AdminProgramSchema) });
export const AdminProgramResponseSchema = z.strictObject({ program: AdminProgramSchema });

/** GET /squad/pulse addition: the caller's own program line (or the upcoming teaser). */
export const PulseProgramSchema = z
  .strictObject({
    programId: z.string(),
    name: z.string(),
    status: z.enum(["upcoming", "live", "settling"]),
    startDate: DateSchema,
    joined: z.boolean(),
    day: z.number().int().nullable(),
    lengthDays: z.number().int(),
    countedDays: z.number().int(),
    target: z.number().int(),
    todayCounted: z.boolean(),
    open: z.array(CheckIdSchema),
    mealsNeeded: z.number().int(),
  })
  .nullable();
export type PulseProgram = z.infer<typeof PulseProgramSchema>;

/** Member profile addition (GET /squad/members/{id}). */
export const MemberProgramSchema = z.strictObject({ programId: z.string(), name: z.string(), countedDays: z.number().int(), cleared: z.boolean() }).nullable();

/** Gym save toast addition. */
export const ProgramSaveSchema = z.strictObject({ day: z.number().int(), countsNow: z.boolean(), newlyCounted: z.boolean() }).nullable();
export type ProgramSave = z.infer<typeof ProgramSaveSchema>;
