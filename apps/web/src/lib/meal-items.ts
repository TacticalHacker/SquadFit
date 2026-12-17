import { FoodItemSchema, MAX_FOOD_ITEMS, itemsTotalProblem, sumItems, type FoodEntry, type FoodItem } from "@calci/shared";

/** One item as typed in the edit sheet (feature 035): every field is text until it is saved. */
export interface ItemDraft {
  key: string;
  name: string;
  amount: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

let next = 0;
const key = () => `item-${++next}`;

export function draftFromItem(it: FoodItem): ItemDraft {
  return {
    key: key(),
    name: it.name,
    amount: it.amount ?? "",
    calories: String(it.calories),
    protein: String(it.protein),
    carbs: String(it.carbs),
    fat: String(it.fat),
  };
}

export function emptyDraft(): ItemDraft {
  return { key: key(), name: "", amount: "", calories: "", protein: "", carbs: "", fat: "" };
}

/** The sheet's starting items: the meal's own, or one item holding the whole meal so it can be split up. */
export function draftsFor(entry: FoodEntry, fallbackName: string): ItemDraft[] {
  if (entry.items?.length) return entry.items.map(draftFromItem);
  const m = entry.macros ?? { protein: 0, carbs: 0, fat: 0 };
  return [draftFromItem({ name: fallbackName, calories: entry.calories, ...m })];
}

const NUMBER = /^\d+(\.\d+)?$/;
const num = (s: string) => {
  const t = s.trim();
  if (t === "") return 0;
  return NUMBER.test(t) ? Number(t) : Number.NaN;
};

/** Running total while typing: unreadable fields count as 0, so the footer never flickers to an error. */
export function draftTotal(drafts: readonly ItemDraft[]) {
  const safe = (s: string) => (Number.isFinite(num(s)) ? num(s) : 0);
  return sumItems(
    drafts.map((d) => ({
      name: "x",
      calories: Math.round(safe(d.calories)),
      protein: Math.round(safe(d.protein) * 10) / 10,
      carbs: Math.round(safe(d.carbs) * 10) / 10,
      fat: Math.round(safe(d.fat) * 10) / 10,
    })),
  );
}

export type ItemsParse = { ok: true; items: FoodItem[] } | { ok: false; error: string; key?: string };

/** Checks every item with the API's own rules; blank grams count as 0. */
export function parseDrafts(drafts: readonly ItemDraft[]): ItemsParse {
  if (drafts.length === 0) return { ok: false, error: "Add at least one item" };
  if (drafts.length > MAX_FOOD_ITEMS) return { ok: false, error: `At most ${MAX_FOOD_ITEMS} items` };
  const items: FoodItem[] = [];
  for (const d of drafts) {
    const label = d.name.trim() || "An item";
    const r = FoodItemSchema.safeParse({
      name: d.name,
      ...(d.amount.trim() ? { amount: d.amount } : {}),
      calories: d.calories.trim() === "" ? Number.NaN : num(d.calories),
      protein: num(d.protein),
      carbs: num(d.carbs),
      fat: num(d.fat),
    });
    if (!r.success) {
      const issue = r.error.issues[0];
      const field = String(issue?.path[0] ?? "");
      const message = field === "name" ? "Give every item a name" : `${label}: ${issue?.message ?? "check the numbers"}`;
      return { ok: false, error: message, key: d.key };
    }
    const { amount, ...rest } = r.data;
    items.push(amount ? { ...rest, amount } : rest);
  }
  const problem = itemsTotalProblem(items);
  return problem ? { ok: false, error: problem } : { ok: true, items };
}

const LEADING = /^\s*(\d+(?:\.\d+)?)(.*)$/;

/**
 * When the number at the start of an amount changes ("2 cups" → "1.5 cups"), scale the item's calories and
 * grams by the same ratio. Returns the draft unchanged when either amount has no leading number, or a value
 * can't be read.
 */
export function scaleOnAmount(d: ItemDraft, nextAmount: string): ItemDraft {
  const before = LEADING.exec(d.amount);
  const after = LEADING.exec(nextAmount);
  const out = { ...d, amount: nextAmount };
  if (!before || !after) return out;
  const from = Number(before[1]);
  const to = Number(after[1]);
  if (!(from > 0) || !(to > 0) || from === to || before[2]!.trim() !== after[2]!.trim()) return out;
  const r = to / from;
  const values = [d.calories, d.protein, d.carbs, d.fat].map(num);
  if (values.some((v) => !Number.isFinite(v))) return out;
  const [cal, p, c, f] = values as [number, number, number, number];
  const g = (v: number) => String(Math.round(v * r * 10) / 10);
  return { ...out, calories: String(Math.round(cal * r)), protein: g(p), carbs: g(c), fat: g(f) };
}
