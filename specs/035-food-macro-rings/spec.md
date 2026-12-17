# Feature Specification: Food macro rings

**Feature Branch**: `035-food-macro-rings`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Roshan, with a screenshot of a photo meal on the Food tab: "This screen looks bore..can you make it look
interesting? Also maybe make MCP show each macro Better? Like this food had mutton egg rice..show each macros..and
overall all..and make it look nice and easy to view in phone". From three phone prototypes (A meal story,
B macro rings, C plate breakdown) he picked **B · Macro rings** (`mockups/macro-rings.png`, edit sheet and AI reply
in `mockups/edit-and-ai.png`).

## Requirement

A meal the AI estimated from a photo shows, on a phone (402 and 360 CSS px wide), each food in it with its own
calories and protein / carbs / fat, and the meal's total, at a glance. Each food can be fixed on its own and the total
follows.

## What changes

- **Data**: a food entry may carry `items` (1–12 foods: `name`, optional `amount` ≤ 30 chars, `calories`
  0–5000, `protein`/`carbs`/`fat` grams). With items, the entry's calories and macros are always their sum
  (`sumItems`, total 1–5000 kcal). Old entries have no items and work as before.
- **AI (MCP)**: `submit_food_estimate` and `upsert_food_log` take `items` (preferred). Totals sent with items are
  ignored. The tool reply lists one line per food ("Rice, 2 cups: 410 kcal · P 8 · C 90 · F 1") under the meal
  total. `get_user_history` shows items on food lines. List foods (standard / own) never take items.
- **API**: `PUT /food/entries/...` takes `items` (typed and photo entries). Items or calories/macros, not both.
  A new total without items, or `items: null`, drops the items so the two can never disagree. A meal move keeps them.
- **Food tab**: an analysed photo meal (and a typed meal with items) is a card: photo banner fading into the card
  with the status pill, name and kcal; three rings, one per macro, filled by its share of the meal's calories with
  the grams in the middle; then a tile per food (kcal, a thin split bar, P/C/F). The whole card is one button.
- **Edit sheet**: "Fix the numbers" lists the foods; tap one to change its name, amount, kcal and grams. Changing
  the number in the amount (e.g. "2 cups" → "1.5 cups") scales its kcal and grams. Add a food, remove one, change
  the meal, remove the meal. The footer shows the new total live and saves everything in one go.
- **Macro colours**: new tokens `--protein`, `--carbs`, `--fat` (light and dark), used only for macro marks: rings,
  bars, dots and P/C/F labels. The day totals get matching dots and the protein bar turns protein blue.
- Pending photos keep their current row and panel.
