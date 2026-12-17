# Tasks: Food macro rings

- [x] T001 `FoodItem`, `FoodItemsSchema`, `sumItems`, `itemsTotalProblem`, `macroShare`, `itemLine` in `packages/shared/src/domain/food-items.ts`
- [x] T002 `items` on `FoodEntry` / `FoodPatch`; `patchValues` keeps totals and items in step (optimistic updates too)
- [x] T003 Contracts: `items` on create (typed), patch (strict: items or totals), MCP `upsert_food_log` and `submit_food_estimate`
- [x] T004 API: store, read and REMOVE `items` (`food-repo.ts`), create/patch/PUT photo paths (`food-write.ts`, `food-entry-put.ts`)
- [x] T005 MCP: items in `submit_food_estimate`, `upsert_food_log` and history; per-food reply lines
- [x] T006 Macro colour tokens in `globals.css`
- [x] T007 `MealCard` (rings and food tiles) and `MealItemsSheet` in `components/meal-card.tsx`; drafts in `lib/meal-items.ts`
- [x] T008 Photo meals and typed meals with items use the card; day totals get macro dots
- [x] T009 Tests: shared, API and web
- [x] T010 `pnpm check` and the web build pass
- [ ] T011 Roshan checks on his iPhone and on a Galaxy S25, and has his AI log a meal with items
