import { z } from "zod";
import { DateSchema } from "../domain/day";
import { FoodNameSchema, OwnFoodInputSchema, ServingLabelSchema } from "../domain/foods";
import { FoodItemsSchema, itemsTotalProblem } from "../domain/food-items";
import { CaptionSchema, PhotoContentTypeSchema, PhotoStatusSchema } from "../domain/photo-entry";
import { FastingViewSchema } from "../domain/fasting";
import { CaloriesSchema, MacrosSchema, MealSchema, ServingsSchema } from "../domain/nutrition";

export const FoodEntrySchema = z.object({
  entryId: z.string(),
  source: z.enum(["typed", "standard", "own", "photo"]),
  foodId: z.string().optional(),
  name: z.string(),
  serving: z.string().optional(),
  servings: z.number(),
  calories: z.number(),
  macros: MacrosSchema.nullable(),
  rate: z.object({ calories: z.number(), macros: MacrosSchema.nullable() }),
  meal: MealSchema,
  photo: z.object({ status: PhotoStatusSchema, caption: z.string(), url: z.string().optional() }).optional(),
  /** Feature 035: the foods in the meal (absent from APIs deployed before it). */
  items: z
    .array(
      z.object({
        name: z.string(),
        amount: z.string().optional(),
        calories: z.number(),
        protein: z.number(),
        carbs: z.number(),
        fat: z.number(),
      }),
    )
    .optional(),
});

export const FoodDayViewSchema = z.object({
  date: DateSchema,
  today: DateSchema,
  timezone: z.string(),
  editable: z.boolean(),
  meals: z.array(z.object({ meal: MealSchema, subtotal: z.number(), entries: z.array(FoodEntrySchema) })),
  ledger: z.object({
    eaten: z.number(),
    burned: z.number(),
    net: z.number(),
    target: z.number(),
    proteinTarget: z.number().nullable().default(null),
    remaining: z.number(),
    macros: z.object({
      protein: z.number(),
      carbs: z.number(),
      fat: z.number(),
      entriesWithoutMacros: z.number(),
    }),
    // default: an API deployed before feature 005 omits it (rollout skew).
    pending: z.number().default(0),
  }),
  /** Fasting tracker: today's view only, null when the tracker is off (or on other days). */
  fasting: FastingViewSchema.nullable().default(null),
});

/** Macros on input may be partial; the server completes them (all-or-none, research R4). */
const PartialMacrosSchema = z.object({
  protein: MacrosSchema.shape.protein.optional(),
  carbs: MacrosSchema.shape.carbs.optional(),
  fat: MacrosSchema.shape.fat.optional(),
});

export const EntryCreateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("typed"),
    meal: MealSchema,
    name: FoodNameSchema,
    calories: CaloriesSchema,
    macros: PartialMacrosSchema.optional(),
    /** Feature 035: the meal's foods; when given, calories and macros are their sum. */
    items: FoodItemsSchema.optional(),
  }),
  z.object({ kind: z.literal("standard"), meal: MealSchema, foodId: z.string(), servings: ServingsSchema }),
  z.object({ kind: z.literal("own"), meal: MealSchema, foodId: z.string(), servings: ServingsSchema }),
]);
export type EntryCreate = z.infer<typeof EntryCreateSchema>;

const ITEMS_OR_TOTALS = "Give items or calories and macros, not both: the items set the totals";

export const EntryPatchSchema = z
  .object({
    caption: CaptionSchema.optional(),
    name: FoodNameSchema.optional(),
    calories: CaloriesSchema.optional(),
    macros: PartialMacrosSchema.nullable().optional(),
    meal: MealSchema.optional(),
    servings: ServingsSchema.optional(),
    /** Feature 035: the meal's foods (typed and photo entries); totals follow. null drops them. */
    items: FoodItemsSchema.nullable().optional(),
  })
  .refine((v) => !v.items || (v.calories === undefined && v.macros === undefined), { message: ITEMS_OR_TOTALS, path: ["items"] })
  .superRefine((v, ctx) => {
    const problem = v.items ? itemsTotalProblem(v.items) : null;
    if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["items"] });
  });
export type EntryPatch = z.infer<typeof EntryPatchSchema>;

/** Photo meal: the picture is already reduced by the browser; the server re-checks type and size (feature 005). */
export const PhotoEntryCreateSchema = z.object({
  meal: MealSchema,
  caption: CaptionSchema.optional(),
  contentType: PhotoContentTypeSchema,
  dataBase64: z.string().min(1),
});
export type PhotoEntryCreate = z.infer<typeof PhotoEntryCreateSchema>;

export const RecentFoodsResponseSchema = z.object({
  foods: z.array(z.object({ name: z.string(), calories: z.number(), macros: MacrosSchema.nullable() })),
});
export type RecentFoodsResponse = z.infer<typeof RecentFoodsResponseSchema>;

export const OwnFoodSchema = z.object({
  foodId: z.string(),
  name: z.string(),
  serving: z.string(),
  calories: z.number(),
  macros: MacrosSchema.nullable(),
});
export const OwnFoodsResponseSchema = z.object({ foods: z.array(OwnFoodSchema) });
export const OwnFoodResponseSchema = z.object({ food: OwnFoodSchema });
export type OwnFood = z.infer<typeof OwnFoodSchema>;

export { OwnFoodInputSchema, ServingLabelSchema };
