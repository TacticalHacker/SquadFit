# Data Model: Squad on the Workouts Screen

No new item types. New attributes only.

| Item | Key | New / changed attributes |
|---|---|---|
| Gym entry | `USER#<sub>` / `ENTRY#<date>#<exerciseId>` | `sets[].doneAt?` (ISO, server-set when the set is newly ticked; kept while ticked; absent when unticked or before this feature). `volumeKg` = Σ weight × reps of **ticked** sets. |
| Squad stats | `USER#<sub>` / `SQUADSTATS` | `lastWorkoutDate: string \| null` (latest workout day). `lastDone: { at: ISO, date: YYYY-MM-DD } \| null` (latest qualifying save whose time falls on the entry's own local date). Absent on old stats → treated as not trained / not training until the next rebuild. |
| Raid contribution | `RAID#<id>` / `CONTRIB#<sub>` | `dayKg: Record<date, rawKg>` (raid days only). Absent → `{}`. |
| Profile | `USER#<sub>` / `PROFILE` | `showTrainingNow: boolean` (absent = false). `trainingPromptAnswered: boolean` (absent = false). |

## Derived on read (pulse)

- `today(member) = localDate(now, member.timezone)`
- `trainedToday = stats.lastWorkoutDate === today(member)`
- `trainingNow = member.showTrainingNow ∧ stats.lastDone.date === today(member) ∧ now − lastDone.at < TRAINING_NOW_MINUTES (45) min`
- Order: you; training now (latest first); trained today (latest `lastDone.at` first when it's on today, else last); not yet (display name).
- Raid (squad timezone): `today = localDate(now, squadTz)`; `todayKg`, `beforeKg`, `daysLeft`, `targetTodayKg` per research R5.

## Validation

- `showTrainingNow`, `trainingPromptAnswered`: booleans, optional in `PUT /me/squad` (absent = unchanged).
- `doneAt` is never accepted from clients (the `GymEntryPut` set schema is strict and unchanged).
