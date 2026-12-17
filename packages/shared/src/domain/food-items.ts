import { z } from "zod";
import { FoodNameSchema } from "./foods";
import { CALORIES_MESSAGE, MacrosSchema, type Macros } from "./nutrition";

/**
 * Feature 035: one food in a meal ("Mutton curry, 1 bowl"), with its own calories and macros.
 * A meal with items keeps its calories and macros as the sum of its items, so the two always agree.
 */
export const MAX_FOOD_ITEMS = 12;
export const ITEM_AMOUNT_MAX = 30;
export const ITEM_CALORIES_MESSAGE = "Item calories must be a whole number from 0 to 5,000";

export const FoodItemSchema = z.object({
  name: FoodNameSchema,
  amount: z
    .string()
    .trim()
    .max(ITEM_AMOUNT_MAX, `Amount must be at most ${ITEM_AMOUNT_MAX} characters`)
    .optional(),
  calories: z.number({ error: ITEM_CALORIES_MESSAGE }).int(ITEM_CALORIES_MESSAGE).min(0, ITEM_CALORIES_MESSAGE).max(5000, ITEM_CALORIES_MESSAGE),
  protein: MacrosSchema.shape.protein,
  carbs: MacrosSchema.shape.carbs,
  fat: MacrosSchema.shape.fat,
});
export type FoodItem = z.output<typeof FoodItemSchema>;

/** Items as sent by a form or an AI: an empty amount means none. */
export function cleanItems(items: readonly FoodItem[]): FoodItem[] {
  return items.map(({ amount, ...rest }) => (amount ? { ...rest, amount } : rest));
}

export const FoodItemsSchema = z
  .array(FoodItemSchema)
  .min(1, "Add at least one item")
  .max(MAX_FOOD_ITEMS, `At most ${MAX_FOOD_ITEMS} items`);

/** The meal's totals from its items. Grams are summed in tenths so floating-point noise cannot change them. */
export function sumItems(items: readonly FoodItem[]): { calories: number; macros: Macros } {
  let cal = 0;
  let p = 0;
  let c = 0;
  let f = 0;
  for (const it of items) {
    cal += it.calories;
    p += Math.round(it.protein * 10);
    c += Math.round(it.carbs * 10);
    f += Math.round(it.fat * 10);
  }
  return { calories: cal, macros: { protein: p / 10, carbs: c / 10, fat: f / 10 } };
}

/** Problem with the items' total, or null. The total follows the same rule as any meal's calories. */
export function itemsTotalProblem(items: readonly FoodItem[]): string | null {
  const { calories, macros } = sumItems(items);
  if (calories < 1 || calories > 5000) return `The items add up to ${calories} kcal. ${CALORIES_MESSAGE}`;
  const grams = MacrosSchema.safeParse(macros);
  return grams.success ? null : "The items' grams add up to more than 500 g of one macro";
}

/** Share of the meal's calories from each macro (4/4/9 kcal per gram), as fractions that add to 1, or null. */
export function macroShare(m: Macros): { protein: number; carbs: number; fat: number } | null {
  const pk = m.protein * 4;
  const ck = m.carbs * 4;
  const fk = m.fat * 9;
  const sum = pk + ck + fk;
  return sum > 0 ? { protein: pk / sum, carbs: ck / sum, fat: fk / sum } : null;
}

/** One plain line per item, for tool replies: "Rice, 2 cups: 410 kcal · P 8 · C 90 · F 1". */
export function itemLine(it: FoodItem): string {
  return `${it.name}${it.amount ? `, ${it.amount}` : ""}: ${it.calories} kcal · P ${it.protein} · C ${it.carbs} · F ${it.fat}`;
}
