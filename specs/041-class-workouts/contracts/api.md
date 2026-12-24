# API changes: 041 class workouts

All existing routes; no new route.

## `PUT /workouts/entries/{date}/{workoutId}`

Body (all optional): `{ minutes?, intensity?: "easy"|"moderate"|"hard", focus?: ("upper"|"lower"|"core"|"full")[] }`.

- New entry on a class activity: logged at `intensity ?? "moderate"`, class rate, optional focus.
- Existing class entry with `intensity` or `focus`: re-rated; minutes from the body or kept.
- `intensity`/`focus` on an activity without `classType` → `400 VALIDATION_FAILED` (`fields.intensity`), nothing stored.
- Edit window and `DAY_LOCKED` unchanged. Response: `DayView`.

## `POST /workouts/custom`, `PUT /workouts/custom/{id}`

`CustomWorkoutInputSchema` + `classType?`. With a class type the server replaces `defaultCalories` with the Moderate
class calories for `defaultMinutes` at the member's effective body weight (capped at 5,000).

## `GET /workouts` (and every route that returns `DayView`)

- `rows[].classType?`
- `rows[].entry.intensity?`, `rows[].entry.focus?`
- `intensityWeek?: { minutes, goal: 150 }` for the viewed date's Monday–Sunday week.
