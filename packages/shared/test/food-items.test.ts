import { describe, expect, it } from "vitest";
import { EntryPatchSchema, applyFoodChange, buildFoodDay, macroShare, sumItems, type FoodEntry } from "../src";

const items = [
  { name: "Mutton curry", amount: "1 bowl", calories: 512, protein: 34, carbs: 14, fat: 36 },
  { name: "Rice", amount: "2 cups", calories: 410, protein: 8, carbs: 90, fat: 1 },
  { name: "Boiled egg", amount: "1 egg", calories: 78, protein: 6, carbs: 1, fat: 5 },
];

const meal: FoodEntry = {
  entryId: "1731300000000-abcdef",
  source: "photo",
  name: "Lunch",
  servings: 1,
  calories: 1000,
  macros: { protein: 48, carbs: 105, fat: 42 },
  rate: { calories: 1000, macros: { protein: 48, carbs: 105, fat: 42 } },
  meal: "lunch",
  photo: { status: "ai", caption: "" },
  items,
};
const day = () => buildFoodDay({ date: "2026-11-11", today: "2026-11-11", timezone: "UTC", target: 2000, burnedCalories: 0, entries: [meal] });
const only = (v: ReturnType<typeof day>) => v.meals.flatMap((m) => m.entries)[0]!;

describe("food items (feature 035)", () => {
  it("adds up calories and grams without float noise", () => {
    expect(sumItems(items)).toEqual({ calories: 1000, macros: { protein: 48, carbs: 105, fat: 42 } });
    expect(sumItems([{ name: "a", calories: 1, protein: 0.1, carbs: 0.2, fat: 0.3 }, { name: "b", calories: 1, protein: 0.2, carbs: 0.1, fat: 0 }]).macros).toEqual({ protein: 0.3, carbs: 0.3, fat: 0.3 });
  });

  it("gives each macro's share of the calories", () => {
    const s = macroShare({ protein: 48, carbs: 105, fat: 42 })!;
    expect(Math.round(s.protein * 100)).toBe(19);
    expect(Math.round(s.carbs * 100)).toBe(42);
    expect(Math.round(s.fat * 100)).toBe(38);
    expect(macroShare({ protein: 0, carbs: 0, fat: 0 })).toBeNull();
  });

  it("optimistic edit: new items set the totals and mark the photo edited", () => {
    const e = only(applyFoodChange(day(), { type: "update", entryId: meal.entryId, patch: { items: items.slice(0, 2) } }));
    expect(e).toMatchObject({ calories: 922, macros: { protein: 42, carbs: 104, fat: 37 }, photo: { status: "edited" } });
    expect(e.items).toHaveLength(2);
  });

  it("optimistic edit: a new total drops the items; a meal move keeps them", () => {
    expect(only(applyFoodChange(day(), { type: "update", entryId: meal.entryId, patch: { calories: 900 } })).items).toBeUndefined();
    expect(only(applyFoodChange(day(), { type: "update", entryId: meal.entryId, patch: { meal: "dinner" } })).items).toHaveLength(3);
  });

  it("patch schema: items or totals, a total in range, at most 12 items", () => {
    expect(EntryPatchSchema.safeParse({ items }).success).toBe(true);
    expect(EntryPatchSchema.safeParse({ items, calories: 10 }).success).toBe(false);
    expect(EntryPatchSchema.safeParse({ items: [{ name: "Water", calories: 0, protein: 0, carbs: 0, fat: 0 }] }).success).toBe(false);
    expect(EntryPatchSchema.safeParse({ items: Array.from({ length: 13 }, () => items[2]) }).success).toBe(false);
    expect(EntryPatchSchema.safeParse({ items: null }).success).toBe(true);
  });
});
