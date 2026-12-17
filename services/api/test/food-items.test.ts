import { describe, expect, it } from "vitest";
import { handle as getFood } from "../src/handlers/food-get";
import { handle as putEntry } from "../src/handlers/food-entry-put";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";
import { callTool, seedKey, toolText } from "./mcp-helpers";
import { addPhoto } from "./photo-helpers";

// Feature 035: the foods in a meal, each with its own macros; the meal's totals are their sum.
const D = "2026-11-11";
const items = [
  { name: "Mutton curry", amount: "1 bowl", calories: 512, protein: 34, carbs: 14, fat: 36 },
  { name: "Rice", amount: "2 cups", calories: 410, protein: 8, carbs: 90, fat: 1 },
  { name: "Boiled egg", amount: "1 egg", calories: 78, protein: 6, carbs: 1, fat: 5 },
];

async function setup() {
  const ctx = makeDeps();
  await seedProfile(ctx.profiles);
  return { ...ctx, token: await seedKey(ctx.deps) };
}
const dayEntries = async (deps: Parameters<typeof getFood>[1]) =>
  parse(await getFood(makeEvent({}), deps)).body.meals.flatMap((m: { entries: any[] }) => m.entries);

describe("submit_food_estimate with items", () => {
  it("saves each food, sets the totals to their sum and lists them in the reply", async () => {
    const { deps, token } = await setup();
    const { entryId } = await addPhoto(deps);
    const r = toolText(await callTool(deps, token, "submit_food_estimate", { date: D, entryId, items }));
    expect(r.isError).toBe(false);
    expect(r.text).toContain("1000 kcal, P 48 g, C 105 g, F 42 g");
    expect(r.text).toContain("- Rice, 2 cups: 410 kcal · P 8 · C 90 · F 1");
    const [e] = await dayEntries(deps);
    expect(e).toMatchObject({ calories: 1000, macros: { protein: 48, carbs: 105, fat: 42 }, photo: { status: "ai" } });
    expect(e.items).toEqual(items);
  });

  it("lets items win over totals sent with them", async () => {
    const { deps, token, food } = await setup();
    const { entryId } = await addPhoto(deps);
    await callTool(deps, token, "submit_food_estimate", { date: D, entryId, items, calories: 5, protein: 1, carbs: 1, fat: 1 });
    expect((await food.getEntry("user-1", D, entryId))?.calories).toBe(1000);
  });

  it("rejects items that add up past 5,000 kcal, and no items with no totals, leaving the meal pending", async () => {
    const { deps, token, food } = await setup();
    const { entryId } = await addPhoto(deps);
    const big = Array.from({ length: 3 }, (_, n) => ({ name: `Big ${n}`, calories: 2000, protein: 1, carbs: 1, fat: 1 }));
    const r1 = toolText(await callTool(deps, token, "submit_food_estimate", { date: D, entryId, items: big }));
    expect(r1.isError).toBe(true);
    expect(r1.text).toMatch(/6000 kcal/);
    const r2 = toolText(await callTool(deps, token, "submit_food_estimate", { date: D, entryId }));
    expect(r2.isError).toBe(true);
    expect((await food.getEntry("user-1", D, entryId))?.photo?.status).toBe("pending");
  });

  it("still takes whole-meal totals without items", async () => {
    const { deps, token, food } = await setup();
    const { entryId } = await addPhoto(deps);
    await callTool(deps, token, "submit_food_estimate", { date: D, entryId, calories: 520, protein: 18, carbs: 82.5, fat: 12 });
    const e = await food.getEntry("user-1", D, entryId);
    expect(e).toMatchObject({ calories: 520, photo: { status: "ai" } });
    expect(e?.items).toBeUndefined();
  });
});

describe("editing a meal's items on the Food screen", () => {
  async function analysed() {
    const ctx = await setup();
    const { entryId } = await addPhoto(ctx.deps);
    await callTool(ctx.deps, ctx.token, "submit_food_estimate", { date: D, entryId, items });
    return { ...ctx, entryId };
  }

  it("takes changed items, marks the meal edited and follows the new sum", async () => {
    const { deps, food, entryId } = await analysed();
    const next = [items[0]!, { ...items[1]!, amount: "1.5 cups", calories: 308, protein: 6, carbs: 68 }];
    const res = await putEntry(makeEvent({ pathParameters: { date: D, entryId }, body: { items: next } }), deps);
    expect(parse(res).status).toBe(200);
    const e = await food.getEntry("user-1", D, entryId);
    expect(e).toMatchObject({ calories: 820, macros: { protein: 40, carbs: 82, fat: 37 }, photo: { status: "edited" } });
    expect(e?.items).toHaveLength(2);
  });

  it("drops the items when only the totals are changed, so the two never disagree", async () => {
    const { deps, food, entryId } = await analysed();
    await putEntry(makeEvent({ pathParameters: { date: D, entryId }, body: { calories: 900 } }), deps);
    const e = await food.getEntry("user-1", D, entryId);
    expect(e?.calories).toBe(900);
    expect(e?.items).toBeUndefined();
  });

  it("keeps the items when only the meal changes", async () => {
    const { deps, food, entryId } = await analysed();
    await putEntry(makeEvent({ pathParameters: { date: D, entryId }, body: { meal: "dinner" } }), deps);
    const e = await food.getEntry("user-1", D, entryId);
    expect(e).toMatchObject({ meal: "dinner", photo: { status: "ai" } });
    expect(e?.items).toEqual(items);
  });

  it("takes new items and a new meal in one save", async () => {
    const { deps, food, entryId } = await analysed();
    const res = await putEntry(makeEvent({ pathParameters: { date: D, entryId }, body: { items: [items[0]!], meal: "dinner" } }), deps);
    expect(parse(res).status).toBe(200);
    const e = await food.getEntry("user-1", D, entryId);
    expect(e).toMatchObject({ meal: "dinner", calories: items[0]!.calories, photo: { status: "edited" } });
    expect(e?.items).toHaveLength(1);
  });

  it("refuses items together with calories, and an empty list", async () => {
    const { deps, entryId } = await analysed();
    for (const body of [{ items, calories: 100 }, { items: [] }]) {
      const res = await putEntry(makeEvent({ pathParameters: { date: D, entryId }, body }), deps);
      expect(parse(res).status).toBe(400);
    }
  });
});

describe("upsert_food_log with items", () => {
  it("creates a free-form entry from items and updates its items by logId", async () => {
    const { deps, token, food } = await setup();
    const r = toolText(await callTool(deps, token, "upsert_food_log", { date: D, meal: "lunch", food: "Mutton thali", items }));
    expect(r.isError).toBe(false);
    expect(r.text).toContain("1000 kcal");
    expect(r.text).toContain("- Boiled egg, 1 egg: 78 kcal");
    const logId = r.text.match(/logId (\S+)/)![1]!;
    const [stored] = await food.listEntriesForDay("user-1", D);
    expect(stored).toMatchObject({ source: "typed", name: "Mutton thali", calories: 1000, macros: { protein: 48, carbs: 105, fat: 42 } });

    const u = toolText(await callTool(deps, token, "upsert_food_log", { logId, items: items.slice(0, 2) }));
    expect(u.isError).toBe(false);
    expect(u.text).toContain("922 kcal");
    expect((await food.listEntriesForDay("user-1", D))[0]?.items).toHaveLength(2);
  });

  it("refuses items for a food from a list", async () => {
    const { deps, token } = await setup();
    const r = toolText(await callTool(deps, token, "upsert_food_log", { date: D, meal: "lunch", food: "sf-egg-boiled", items }));
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/follow the servings/);
  });

  it("shows items in get_user_history", async () => {
    const { deps, token } = await setup();
    await callTool(deps, token, "upsert_food_log", { date: D, meal: "lunch", food: "Mutton thali", items });
    const h = JSON.parse(toolText(await callTool(deps, token, "get_user_history", { startDate: D, endDate: D })).text);
    expect(h.days[0].food[0].items).toEqual(items);
  });
});
