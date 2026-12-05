# Quickstart: Weekly Squad League

## Prerequisites

`pnpm install`, AWS creds for `AWS_PROFILE=macmini-raj` (ap-south-1) for the deploy steps only.

## Local checks

```sh
pnpm check     # typecheck + lint + tests, incl. packages/shared/src/domain/league.test.ts
pnpm synth     # Api stack must stay ≤ 500 resources (no new routes: /squad/boards → /squad/league)
```

## Scenarios (against a dev stack)

1. **Scoring**: as a member with weekly target 3, tick a set on 4 days this week (3 earlier sessions of bench, then a heavier bench). `GET /squad/league` gives your row 10×4 + 25 + 5 + 15 = 85 points, with breakdown `workout_day ×4 40 · target 25 · extra_day ×1 5 · pr ×1 15`.
2. **Drafts earn nothing**: save a gym entry with only unticked sets. Points don't change.
3. **Not started**: a member with no writes this week is in `notStarted`, never ranked.
4. **Movement**: at squad 00:00, move ahead of someone today; your row shows `movement: 1`.
5. **Rival**: as #2 with a 12-point gap on Saturday without training today, `rival.path` = `[workout_day ×1 (10), pr ×1 (15)]`.
6. **Freeze**: after Sunday 23:59 squad time, open Squad. `LEAGUE#global/WEEK#<ws>` exists, the champion shows a crown on avatars (header, feed, strip), and a champion card is in the feed. Edit a Sunday entry on Monday: the breakdown changes, the frozen ranks don't.
7. **Titles**: in a month where only one member synced 8k steps, the title race doesn't list Step Lord.
8. **Feed**: log a session with 2 PRs. The feed shows one session card; reacting puts the reaction on that card.
9. **Workouts strip**: as #2, the strip reads "#2 this week · 12 behind <name>". With 0 points it reads "Log today to join the league". Saving a set that adds points shows the toast.
10. **Bodyweight**: `/squad` shows your own weight card under the feed, and so does your own profile. Another member's profile doesn't.

## Rollout

1. Deploy (`pnpm deploy:dev`, then prod).
2. `pnpm admin squad backfill` (stats gain `sessionsBefore`).
3. `pnpm admin squad migrate-sessions` (PR reactions → session cards).
4. `pnpm admin squad league-backfill` (current week's points).
