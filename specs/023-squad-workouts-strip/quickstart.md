# Quickstart: Squad on the Workouts Screen

## Checks

```sh
pnpm check          # typecheck + lint + tests
pnpm synth          # Api stack still synthesises, resource count < 500
```

## Manual run (dev stage, after `pnpm deploy:dev` and the web app on :3000)

Use 3 accounts (A, B, C); make C hidden (Settings → Squad → leaderboard off).

1. **Volume fix**: as A, log 6 sets of an exercise and tick 2. The Gym tab volume equals the 2 ticked sets.
   Run `pnpm admin gym volume-backfill` twice: the second run reports 0 changes.
2. **Strip**: as B, open `/workouts/gym` (today). Expect: B first, A filled, C absent; "1 of 2 trained today".
   Open a past date: no strip. Tap A → `/squad/today#member-<A>`; tap the text → `/squad`.
3. **Prompt + training now**: A sees "Let your squad see when you're training?" after the save; tap **Turn on**.
   B's strip (≤ 60 s, or switch tabs back) shows A pulsing and "A is training now". Log a set for yesterday as A,
   or edit reps: B's signal does not restart. After 45 minutes with no new tick, it's gone and A is still filled.
4. **Raid**: as an admin, create a raid starting now with "Show contributors" on. As A, tick sets: B's strip shows
   "Today x / y t · N days left"; A's own save shows "+x kg" at once. Reach today's target → "Today's share done".
5. **Breakdown**: on `/squad`, the raid card lists A (first contributor), then B, with kg and today kg, no ranks, and
   "1 member still to contribute" while one visible member has 0 kg. C's kg (if any) shows only as "Others".
