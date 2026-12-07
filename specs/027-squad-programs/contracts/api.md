# API Contracts: Squad Programs (027)

The zod schemas live in `packages/shared/src/contracts/program.ts`. All responses are `.strict()`. Every route needs a Cognito token. The admin routes also need `requireAdmin` (403 `FORBIDDEN`).

## Shared shapes

```ts
ProgramChecks = { meals?: { min: int 1–5 }, moved?: true, protein?: true, steps?: { min: int 1000–50000 } }  // ≥ 1 key
ProgramGoal   = { type: "lose", kg: number 0.5–10 (0.5 steps) } | { type: "protein" } | { type: "habit" }
ProgramStatus = "draft" | "upcoming" | "live" | "settling" | "ended" | "cancelled"
CheckId       = "meals" | "moved" | "protein" | "steps"

ProgramInfo = {            // what any member may read about a published program
  programId, name, pitch, startDate, lengthDays, endDate, status, checks, clearDays,
  sections: { title, body }[], weekFocus: string[], suggestedTargets: { dailyCalorieTarget, dailyProteinTarget } | null,
  joinUntil: date,         // S + 6
  day: int | null,         // squad-today program day while live
}

ProgramMemberRow = {       // visible members only, join order; never goal/weight/food/calories
  member: SquadMember,     // userId, displayName, avatarUrl, isYou
  countedDays: int, todayCounted: boolean, cleared: boolean,
}
```

## `GET /squad/program?id=<programId>`

Without `id`, this returns the current program: live or settling, else the nearest upcoming, else the latest ended within 7 days. `{ program: null }` when there is none. Drafts are returned only to admins, with `?id=`.

```ts
ProgramCardResponse = {
  program: ProgramInfo | null,
  squad: { joined: int, showedUpToday: int, members: ProgramMemberRow[] } | null,   // counts include hidden members
  you: null | {                           // the caller's own block (also for hidden callers)
    joined: boolean, canJoin: boolean, joinBlockedBy: "closed" | "in_other_program" | null,
    goal: ProgramGoal | null,
    joinDate: date | null, windowDays: int, target: int, countedDays: int, counted: date[],
    today: { date, counts: boolean, open: CheckId[], mealsNeeded: int } | null,   // only while live
    milestones: { d7: date | null, d14: date | null }, clearedAt: date | null,
    goalProgress: { type: "lose", kg: number, changeKg: number | null } | null,  // own only
    weeks: WeekSummary[],                 // finished weeks + the current one
    final: boolean,                       // status ended
    proteinTargetConfirmed: boolean,
  },
}
WeekSummary = { week: int, from: date, to: date, counted: int, days: int, liftsImproved: int,
                proteinDays: int | null, weightChangeKg: number | null, hint: "quick_loss" | "recovery" | null }
```

Side effect: none. Unlike the league, the read does not rebuild the caller's own progress, because the write hooks keep it current.

## `PUT /me/program`

```ts
ProgramMeRequest =
  | { action: "join", programId, goal: ProgramGoal,
      targets?: { dailyCalorieTarget: int, dailyProteinTarget: int },   // confirms targets (protein goal without a target)
      useSuggestedTargets?: boolean }                                     // adopt program suggestion (off by default)
  | { action: "goal", programId, goal: ProgramGoal }
  | { action: "leave", programId }
→ 200 ProgramCardResponse (fresh, for that program)
```

Errors:
- 404 `NOT_FOUND`: the program is missing or a draft.
- 409 `JOIN_CLOSED`: past S+6, ended or cancelled.
- 409 `IN_PROGRAM`: the member is in another upcoming, live or settling program. The body carries `programId`.
- 422 `PROTEIN_TARGET_REQUIRED`: protein goal with no confirmed target and no `targets` or `useSuggestedTargets`.
- 409 `NOT_JOINED`: `goal` or `leave` when not in the program.
- 409 `PROGRAM_ENDED`: `goal` after the program ended.

`join` and `leave` are idempotent.

## `GET /squad/pulse` addition

```ts
SquadPulse.program = null
  | { programId, name, status: "upcoming", startDate, joined: boolean }
  | { programId, name, status: "live" | "settling", day: int, lengthDays: int, joined: true,
      countedDays: int, target: int, todayCounted: boolean, open: CheckId[], mealsNeeded: int }
```

Live programs are reported only when the caller has joined. Otherwise the field is null, or the upcoming teaser, which disappears after `joinUntil`.

## `GET /squad/members/{id}` addition

```ts
MemberProfile.program = { programId, name, countedDays: int, cleared: boolean } | null   // current membership, visible owners only
MemberProfile.programsCleared = int
```

## `GymSaveResult` addition

```ts
GymSaveResult.program = { day: int, countsNow: boolean, newlyCounted: boolean } | null
```

The toast shows "Day 12 counts" when `newlyCounted` is true.

## Feed (`GET /squad/feed`)

These feed item kinds are added: `program_joined`, `program_milestone` (`days: 7 | 14`) and `program_cleared` (`days`). Each payload carries `programId` and `name`. They take the existing reactions, and reactions are not allowed on your own items.

## Admin

### `GET /admin/programs`
→ `{ programs: (ProgramInfo & { status, publishedAt, cancelledAt, updatedAt, joined: int })[] }`, newest start first, including drafts.

### `POST /admin/programs`
Body `ProgramInput` (below) → 201 `{ program }` (draft). 409 `PROGRAM_RULE` with `fields: Record<string, string>` on a rule break.

```ts
ProgramInput = { name, pitch, startDate, lengthDays, checks: ProgramChecks, clearDays,
                 sections: { title, body }[], weekFocus: string[], suggestedTargets?: {...} | null }
```

### `PUT /admin/programs/{programId}`

```ts
AdminProgramAction =
  | { action: "edit", expectedUpdatedAt, input: ProgramInput }   // locked fields must be unchanged once live
  | { action: "publish", expectedUpdatedAt }
  | { action: "cancel", expectedUpdatedAt }
  | { action: "delete", expectedUpdatedAt }                       // draft or upcoming only
→ 200 { program } | 204 (delete)
```

Errors: 409 `STALE`, 409 `PROGRAM_RULE` (`fields`) for validation, overlap, the 3-upcoming limit or locked fields, and 404.

## MCP `get_full_context` addition

```ts
program: null | { name, status, day, lengthDays, checks, goal: ProgramGoal, countedDays, target,
                  today: { counts, open: CheckId[], mealsNeeded } | null, clearedAt: date | null }
```

This is the key member's own data only.
