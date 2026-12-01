# API Contracts: Squad on the Workouts Screen

## GET /squad/pulse (Cognito; served by the `squad-raids` function)

`SquadPulseSchema` (strict):

```ts
{
  members: Array<{            // visible members + viewer, already in strip order; viewer first
    userId: string; displayName: string; avatarUrl: string | null; isYou: boolean;
    trainedToday: boolean;
    trainingNow: boolean;      // always false for the viewer's own row in the training line (UI), true allowed for ring
  }>;
  you: { askTrainingNow: boolean; showTrainingNow: boolean };
  raid: null | {
    raidId: string; name: string;
    targetKg: number; totalKg: number;          // counted (after cap)
    todayKg: number; targetTodayKg: number; todayDone: boolean;
    daysLeft: number;                            // including today, squad timezone
    split: null | { segments: Array<{ userId; displayName; avatarUrl; kg; isYou }>; othersKg: number };
  };
}
```

Never includes save times, timezone, username, calories, body weight or targets. `raid` is non-null only while the
raid is live (`raidStatus === "live"`).

409 `PROFILE_REQUIRED` when the caller has no profile.

## GET /squad/raid (changed)

`RaidCard` gains:

- `split.segments[].todayKg: number` (counted kg today, squad timezone)
- `stillToContribute: number | null`: visible eligible members with 0 counted kg (null when contributors are off)
- `today: { kg: number; targetKg: number; done: boolean } | null` (live raids only)

## PUT /me/squad (changed)

Body (`SquadSettingsInputSchema`) gains optional `showTrainingNow: boolean` and `trainingPromptAnswered: boolean`.
`OwnProfile.squad` gains `showTrainingNow` (default false). The response is unchanged otherwise.

## Gym save (`GymSaveResult`) and MCP

Unchanged shape. The stored `volumeKg` (and the `entry.volumeKg` in the result) now counts ticked sets only.
