# Feature Specification: Class workouts & voice log

**Feature Branch**: `041-class-workouts`

**Created**: 2026-12-09

**Status**: Clarified

**Input**: Contributor proposal (Smrati, via PR): "Aerobics, Zumba, power yoga, CrossFit and other class tracker with intensity, body part focus (upper, lower and others) and a voice assistant to log by speaking".

## Problem

Activities (feature 002, own-only since 007) are a name, minutes and a fixed calorie rate. A Zumba class, a gentle
power yoga flow and a brutal CrossFit WOD all look the same: no effort level, no idea what the class worked, and
calories are whatever the member typed once. Logging also means finding the row and typing minutes, which is slow
right after a sweaty class.

**One rule**: say or tap what you did, how hard it felt and what it worked. The app does the maths.

## Clarifications

### Session 2026-12-09

- Q: Should class focus, intensity or intensity minutes be visible to the squad? → A: **No**, own data only, so
  constitution VI needs no amendment. The squad still sees the workout day exactly as today.
- Q: Do intensity minutes earn league points? → A: **No.** Scoring (feature 026) is untouched.
- Q: Should the voice assistant speak back? → A: a short spoken confirmation ("Zumba, 45 minutes, hard. Saved.")
  using the browser's speech synthesis, **off by default**, toggled in the voice sheet and kept on the device.
- Q: Which class types? → A: keep it short: Aerobics, Zumba, Power yoga, CrossFit, Other.
- Q: Old activity entries with no intensity? → A: shown as before, and they count 0 intensity minutes.
- Q: AI clients (MCP)? → A: out of scope for this feature; `upsert_workout_log` is unchanged.

## User Scenarios & Testing

### User Story 1 - Add a class in one tap (Priority: P1)

On the Activities tab a member taps a class chip (Aerobics, Zumba, Power yoga, CrossFit, Other class) and it becomes
one of their own activities, with sensible default minutes and calories worked out from their body weight.

**Independent Test**: With no activities and 70 kg body weight, tap "Zumba" and see a Zumba row with 45 min · 341 kcal.

**Acceptance Scenarios**:

1. **Given** no Zumba activity, **When** the member taps the Zumba chip, **Then** an own activity "Zumba" with class
   type `zumba`, 45 default minutes and calories from `classCalories(zumba, moderate, 70 kg, 45)` is created.
2. **Given** the member already has Zumba, **Then** the chip is not offered again.
3. **Given** "Other class", **When** tapped, **Then** My workouts opens, where the add form has a Class type field
   (e.g. "Bollywood dance" as Other class).
4. **Given** an existing own activity, **When** edited, **Then** the member can set or clear its class type.

### User Story 2 - Log how hard and what it worked (Priority: P1)

Ticking a class logs it at Moderate. The logged row's panel (the same one that holds the minutes stepper) adds
intensity (Easy · Moderate · Hard) and focus chips (Upper · Lower · Core · Full body, more than one allowed).
Calories follow the intensity.

**Independent Test**: Tick Zumba, choose Hard and Lower, save, see "45 min · Hard · Lower" and higher calories than
Moderate.

**Acceptance Scenarios**:

1. **Given** a class activity, **When** ticked, **Then** it is logged as Moderate with its default minutes (one tap,
   as today); tapping the logged row shows Easy · Moderate · Hard and the focus chips.
2. **Given** Hard, **Then** calories use the class's hard MET; changing minutes or intensity updates calories live.
3. **Given** a non-class activity (e.g. "Badminton"), **Then** ticking works exactly as today (no sheet).
4. **Given** a locked day (outside the edit window), **Then** intensity and focus are read-only.

### User Story 3 - Log by voice (Priority: P1)

A mic button on the Activities tab opens "Say it": the member says "45 minutes of Zumba, hard, mostly legs" and sees
a filled-in preview to confirm.

**Independent Test**: Say "power yoga for an hour, easy, core" → preview "Power yoga · 60 min · Easy · Core" → Save →
entry exists on today.

**Acceptance Scenarios**:

1. **Given** speech recognition is available, **When** the member taps the mic and speaks, **Then** the live
   transcript shows and, when they stop, a preview card appears with class, minutes, intensity, focus and day.
2. **Given** "yesterday" or "on Monday" inside the edit window, **Then** the preview uses that day; outside it, the
   preview says the day can't be changed any more and offers today.
3. **Given** a name that matches one of the member's own activities ("badminton 30 minutes"), **Then** that activity
   is used, class or not.
4. **Given** a class type the member doesn't have yet ("zumba"), **Then** the preview says "Adds Zumba to your
   activities" and Save creates it first.
5. **Given** anything not understood, **Then** the preview shows what was heard with the missing parts as chips to
   tap. Nothing is saved without **Save**.
6. **Given** a browser without speech recognition (e.g. Firefox), **Then** the sheet shows a text box ("Type it, or
   use your keyboard's mic") that goes through the same parser.

### User Story 4 - See my intensity minutes (Priority: P2)

The Activities tab shows "Intensity minutes this week: 95 of 150", where Moderate counts once and Hard counts twice
(WHO 150 moderate / 75 vigorous; same convention as Garmin). Own only.

**Acceptance Scenarios**:

1. **Given** Zumba 45 min Hard and Power yoga 60 min Easy this week, **Then** the figure is 90.
2. **Given** a ticked gym set, **Then** it does not add intensity minutes (gym has its own figures).

### Edge Cases

- "An hour and a half", "90 min", "forty five minutes", "half an hour" all parse; minutes above the existing
  `MinutesSchema` maximum are refused with the usual message.
- A class name the member already uses for a non-class activity ("Zumba") → that activity is matched; the chip shows
  "You already have Zumba. Make it a class in My workouts."
- Mishearings: "zoomba", "cross fit", "power yoga" vs "yoga" (yoga alone → Power yoga only if the member has no
  other yoga activity).
- Two activities named alike → the preview lists both to pick from.
- Mic permission denied → plain line "Mic is off for this site. You can type instead." and the text box.
- Body weight not set → `effectiveBodyWeight` default (75 kg), same as gym calories.
- AI-adjusted calories (`aiNote`): a member edit of minutes or intensity clears it, as today.

## Requirements

### Class types and calories

- **FR-001**: Class types: `aerobics`, `zumba`, `power_yoga`, `crossfit`, `other`. Stored as optional `classType` on
  the member's own activity (no built-in list returns; feature 007 stays true).
- **FR-002**: A class entry's rate snapshot is `60 min : round(MET × body kg)` kcal, so every existing calorie path
  (`caloriesFor`, the minutes stepper, the AI adjustment) keeps working. Calories = that rate × minutes, via pure `classCalories` in
  `packages/shared/src/domain/classes.ts`. MET table (2024 Adult Compendium of Physical Activities):

  | Class | Easy | Moderate | Hard |
  |---|---|---|---|
  | Aerobics | 4.8 (low impact) | 7.3 (general) | 8.0 (high impact) |
  | Zumba | 5.5 (home video) | 6.5 (group class) | 8.0 (high-impact aerobic dance) |
  | Power yoga | 2.7 (vinyasa) | 4.0 (power) | 8.0 (hatha, high intensity) |
  | CrossFit | 7.0 (HIIT moderate) | 7.5 (vigorous circuit) | 11.0 (vigorous HIIT) |
  | Other | 3.5 | 5.0 | 8.0 |

  Worked example: Zumba, Moderate, 70 kg, 45 min: rate 455 kcal/h → 341 kcal. Hard at 75 kg: 600 kcal/h → 450 kcal.
  A class activity's default calories are worked out the same way (Moderate) on create and edit.
- **FR-003**: Calories are never ranked or shown to others (constitution VI unchanged).

### Entry fields

- **FR-004**: An activity entry may carry `intensity` (`easy|moderate|hard`) and `focus` (non-empty set of
  `upper|lower|core|full`). Both optional; snapshotted on the entry like name and rate.
- **FR-005**: `PUT /workouts/entries/{date}/{workoutId}` accepts optional `intensity` and `focus` in `EntryPutSchema`.
  **No new route** (the Api stack budget is unchanged). Custom workout create/update accept optional `classType`.
- **FR-006**: Edit window, "today" and workout-day rules are unchanged and server-side (constitution V).

### Intensity minutes

- **FR-007**: Pure `intensityMinutes(entries)`: moderate × 1, hard × 2, easy and unset × 0. Week is Monday–Sunday of
  the viewed date (member-local entry dates), served on the existing day view (`GET /workouts`) as
  `intensityWeek { minutes, goal: 150 }`.

### Voice

- **FR-008**: Speech uses the browser's Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, Chrome and
  Safari 14.5+ including iOS); no new dependency. Audio is handled by the browser's own engine; SquadFit receives
  only the confirmed fields through the normal PUT. Transcripts are never sent to or logged by the API.
- **FR-009**: Pure `parseClassUtterance(text, ownActivities, today)` in shared → `{ activityId | classType, minutes,
  intensity, focus, date, unknown[] }`. English only in v1 (`lang` from the browser, `en-*`).
- **FR-010**: Optional spoken confirmation via `speechSynthesis`, toggle "Read back what I log" in the voice sheet,
  default off, kept on the device (`sf:voice-readback:v1`).

### Web and wording

- **FR-011**: UI uses the Training Log tokens and `form-bits` classes; class chips use `chipClass`, selected
  `bg-accent-soft` + accent border; the one primary per sheet is **Save** (`buttonClass`); mic is lucide `Mic`
  (20, strokeWidth 1.75); sheets are `BottomSheet` with `SheetClose`.
- **FR-012**: Wording in `plain.ts` (`CLASS_COPY`, `intensityLabel`, `focusLine`, `voicePreviewLine`). Never
  "missed", "failed" or shaming lines about effort; Easy is a fine answer.

### Key Entities

- **CustomWorkout** + `classType?`.
- **WorkoutEntry** + `intensity?`, `focus?` (item `USER#<sub>/WORKOUT#…` unchanged key, new attributes only).
- **Device setting** `sf:voice-readback:v1`.

## Success Criteria

- **SC-001**: A repeat class is logged in 2 taps (tick, Save) or one spoken sentence + Save.
- **SC-002**: 9 of 10 sample phrases in the parser test set fill class, minutes and intensity correctly.
- **SC-003**: No change to league points, raid totals, squad views or the Api stack resource count.

## Assumptions

- Members already use iPhone Safari or Chrome; Firefox users get the typed fallback.
- MET values are estimates; the AI coach may still adjust calories (feature 007).
- Tests follow "lean tests": `classCalories`, `intensityMinutes`, `parseClassUtterance` (happy path + key misses),
  and one entry-put test for the edit window with the new fields.
