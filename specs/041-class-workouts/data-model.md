# Data model: 041 class workouts

No new items or keys. New optional attributes only; old items read exactly as before.

| Item | Key | New attributes |
|---|---|---|
| Own activity | `USER#<sub>` / `WORKOUT#c-<uuid>` | `classType?`: `aerobics \| zumba \| power_yoga \| crossfit \| other`. Set by create/edit; an edit without it removes it. |
| Activity entry | `USER#<sub>` / `ENTRY#<date>#c-<uuid>` | `intensity?`: `easy \| moderate \| hard`; `focus?`: list of `upper \| lower \| core \| full` (absent when empty). For classes `rateMinutes = 60`, `rateCalories = round(MET × body kg)`. |
| Device | `localStorage` `sf:voice-readback:v1` | `"1"` = read back after a voice save. |

Rules:

- A class tick (no body) stores `intensity: "moderate"` and the Moderate rate.
- An intensity or focus change (`updateEntryClass`) re-rates from the activity's `classType` (kept after the activity
  is removed), sets minutes and calories, and removes `aiNote` like any member edit.
- Intensity minutes are derived on read: never stored.
