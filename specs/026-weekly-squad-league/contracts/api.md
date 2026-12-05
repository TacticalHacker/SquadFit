# API contracts: Weekly Squad League

All routes are Cognito-authenticated. Schemas live in `packages/shared/src/contracts/league.ts` (strict zod). People are only ever `SquadMemberSchema` (`userId, displayName, avatarUrl, isYou`). No kg, volume, bodyweight, calories, timezone or username.

## GET /squad/league (replaces GET /squad/boards)

Query: none (live), `?week=YYYY-MM-DD` (a closed week), or `?history=1`.

### Live (`LeagueResponseSchema`)

```ts
{
  viewer: { hidden: boolean; nutritionPrompt: boolean; targetsPrompt: boolean },
  week: { start: Date, end: Date, endsAt: ISO, status: "live" },
  rows: {
    member: SquadMember,
    rank: number,              // competition rank among members with points
    points: number,
    movement: number | null,   // + up, − down, 0 same, null = no rank at 00:00 today
    breakdown: { type: PointType, count: number, points: number }[],
    titles: TitleId[],         // titles held this month (awarded last month)
    champion: boolean,         // last week's #1
  }[],
  notStarted: SquadMember[],   // 0 points, unranked
  you: { rank: number | null, points: number, gap: { memberName: string, points: number, direction: "behind" | "ahead" } | null },
  rival: null | { member: SquadMember, gap: number, mode: "catch", path: { type: "workout_day" | "pr" | "steps_day" | "protein_day", count: number, points: number }[] | null }   // path null = out of reach
       | { member: SquadMember, gap: number, mode: "lead" },
  joinPrompt: boolean,         // viewer has 0 points (rival card shows "Log a workout to join …")
  lastPodium: null | { weekStart: Date, rows: { member: SquadMember, rank: number, points: number }[] }, // Monday before anyone scores
  titleRace: { title: TitleId, leader: { member: SquadMember, value: number }, runnerUp: { member: SquadMember, value: number } }[],
  month: "YYYY-MM",
}
```

Rules: `rival` is null when fewer than 3 visible members have points or the viewer has 0 points (then `joinPrompt` is true). Hidden members never appear except the hidden viewer's own `you` figures.

### Closed week (`?week=`)

`{ week: { start, end, status: "frozen" | "closing" }, rows: { member: SquadMember | null /* former */, rank, points, champion }[], you: { rank: number | null, points: number, breakdown } }`. `closing` = the record has not been written yet (it is written by this request when possible).

### History (`?history=1`)

`{ weeks: { weekStart, champion: SquadMember | null /* null = former or no winner */, noWinner: boolean, yourRank: number | null }[] }` (newest first, ≤ 52).

## GET /squad/pulse (+ league)

`league: { rank: number | null, points: number, gapToAbove: number | null, aboveName: string | null, leadOver: { name, points } | null }`. `rank: null` means "Log today to join the league".

## Gym save result (PUT /workouts/gym/entries/…)

`GymSaveResult.league?: { added: number, rank: number | null, rankChanged: boolean }`: the caller's own points change from this save. It drives the toast "+25 pts · you're #1".

## GET /me (+ league badges)

`league: { championId: string | null, titles: { userId: string, titles: TitleId[] }[] }`: only members visible to the caller.

## GET /squad/members/{id} (+ crowns, titles)

`crowns: number` (frozen weeks won), `titles: TitleId[]` (held this month).

## GET /squad/feed (session and league cards)

`kind` adds `league_pass`, `league_champion`, `title`. New nullable fields: `league: { passed: SquadMember | null, rank: number | null, weekStart: Date | null, points: number | null } | null`, `title: { title: TitleId, month: string, value: number } | null`. `workout_day` items are listed for every workout day (no longer only when posted). `pr` items are no longer returned.

## Operator CLI

- `pnpm admin squad league-backfill`: rebuilds every member's current-week league item (run after `squad backfill`).
- `pnpm admin squad migrate-sessions`: moves reactions from `pr#` feed items to `day#` session items and deletes the PR items. Safe to re-run.
