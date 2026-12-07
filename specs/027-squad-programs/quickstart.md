# Quickstart: validating Squad Programs (027)

## Prerequisites

- `pnpm install`, then `pnpm check`. This must pass, including `packages/shared/src/domain/program.test.ts` and the new handler tests.
- `pnpm synth`. The stack test asserts the Api stack is ≤ 500 resources (expected 496).
- For a deployed check: `pnpm deploy:dev`, one admin (`pnpm admin admins add <you>`) and two other members (one of them hidden from the leaderboard).

## Automated checks (domain)

`program.test.ts` covers the spec's worked examples:

| Case | Expect |
|---|---|
| Lunch + dinner + ticked gym set | day counts |
| 3 meals, no workout, 6,200 / 8,000 steps | doesn't count; open = `moved` |
| Only lunch + gym, then dinner added the next day | the next refresh counts it |
| Join on day 5 of 30, `clearDays` 20 | target 18 |
| 20th counted day | `clearedAt` set; a later removal keeps it |
| Meals only, never moves | 0 days |
| Calories 4,000 vs 1,200 on otherwise identical days | identical results |
| Status at S−1, S, S+L−1, S+L, S+L+2 (squad timezone) | upcoming, live, live, settling, ended |
| Live edit of `startDate`, `checks` or `clearDays` | locked |
| Overlapping publish, 4th upcoming | `PROGRAM_RULE` |
| Weekly weight change −1.2 kg | `quick_loss` hint |

## Manual end-to-end (dev)

1. **Admin publishes**: Settings → Admin → Programs → New. Enter "30-Day Lean Cut", start next Monday, 30 days, checks Meals 2 + Moved, clear 20, the blueprint's sections and four week-focus lines, and suggested 2,050 kcal / 150 g. Save as a draft: members don't see it. Publish it.
2. **Discover and join**: as member A, open `/squad`. The Upcoming card appears with Join; Workouts shows the teaser line. Join with "Lose weight 3 kg". The card shows "You're in · starts in N days". As hidden member B, join with "Hit protein" without a target: the sheet asks to confirm one, then succeeds. Joining from the card takes at most 3 taps: card → Join → goal → confirm (SC-001).
3. **Privacy**: as member C (not joined), the card shows "2 in", only A's avatar, and never a goal or weight. `GET /squad/program` contains no `goal`, weight or calorie fields for others.
4. **Counting with no extra logging** (set the program start to today in dev): as A, log lunch and dinner and tick one gym set. The gym toast shows "Day 1 counts" and the card shows "Today counts". C sees A marked as showed up, and "2 in · 1 showed up today" (B is counted if B also qualified).
5. **Edit window**: delete A's dinner. Today no longer counts; the open checks read "One more meal".
6. **Feed**: C sees "A joined the 30-Day Lean Cut" and can react 🔥. Nothing is posted for B.
7. **Leave and rejoin**: A leaves. A's avatar and moments are gone; the stickers stay. Rejoining inside the join window restores the counted days.
8. **Coach**: A's AI agent calls `get_full_context`; `program` shows day, counted days, open checks and A's own goal.
9. **Foods**: search "chapathi", "paneer bhurji", "palak paneer", "kootu" and "cucumber" in the food add panel. Each returns a built-in item.
10. **Finale** (dev: a program that ended 3 days ago): the program page shows the finale. The share image draws with no weight line by default, and with "−x.x kg" when the switch is on.
