import { describe, expect, it } from "vitest";
import type { FoodEntry } from "@calci/shared";
import { draftFromItem, draftTotal, draftsFor, emptyDraft, parseDrafts, scaleOnAmount } from "./meal-items";

const rice = { name: "Rice", amount: "2 cups", calories: 410, protein: 8, carbs: 90, fat: 1 };
const egg = { name: "Boiled egg", amount: "1 egg", calories: 78, protein: 6, carbs: 1, fat: 5 };

describe("meal items in the edit sheet", () => {
  it("starts from the meal's items, or one item holding the whole meal", () => {
    const base = { entryId: "x", source: "photo", name: "Lunch", servings: 1, meal: "lunch", rate: { calories: 0, macros: null } } as const;
    const withItems: FoodEntry = { ...base, calories: 488, macros: { protein: 14, carbs: 91, fat: 6 }, items: [rice, egg] };
    expect(draftsFor(withItems, "Meal").map((d) => d.name)).toEqual(["Rice", "Boiled egg"]);
    const lump: FoodEntry = { ...base, calories: 600, macros: { protein: 20, carbs: 70, fat: 25 } };
    expect(draftsFor(lump, "Whole meal")).toMatchObject([{ name: "Whole meal", calories: "600", protein: "20", carbs: "70", fat: "25" }]);
  });

  it("parses drafts with blank grams as 0 and no blank amount", () => {
    const d = { ...emptyDraft(), name: " Dal ", calories: "180", protein: "9" };
    const r = parseDrafts([d]);
    expect(r).toEqual({ ok: true, items: [{ name: "Dal", calories: 180, protein: 9, carbs: 0, fat: 0 }] });
  });

  it("names the item with a problem", () => {
    expect(parseDrafts([{ ...draftFromItem(rice), protein: "8.25" }])).toMatchObject({ ok: false, error: expect.stringContaining("Rice:") });
    expect(parseDrafts([{ ...draftFromItem(rice), name: "" }])).toMatchObject({ ok: false, error: "Give every item a name" });
    expect(parseDrafts([{ ...draftFromItem(rice), calories: "" }])).toMatchObject({ ok: false });
    expect(parseDrafts([])).toMatchObject({ ok: false });
    expect(parseDrafts([{ ...draftFromItem(rice), calories: "0" }])).toMatchObject({ ok: false, error: expect.stringContaining("0 kcal") });
  });

  it("keeps a running total that ignores half-typed fields", () => {
    expect(draftTotal([draftFromItem(rice), { ...draftFromItem(egg), protein: "6." }])).toEqual({
      calories: 488,
      macros: { protein: 8, carbs: 91, fat: 6 },
    });
  });

  it("scales calories and grams when the amount's number changes", () => {
    expect(scaleOnAmount(draftFromItem(rice), "1.5 cups")).toMatchObject({ amount: "1.5 cups", calories: "308", protein: "6", carbs: "67.5", fat: "0.8" });
    expect(scaleOnAmount(draftFromItem(rice), "a bowl")).toMatchObject({ amount: "a bowl", calories: "410" });
    expect(scaleOnAmount(draftFromItem(rice), "2 plates")).toMatchObject({ calories: "410" });
  });
});
