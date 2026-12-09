# Feature Specification: Clear weight entry — equipment & one-arm

**Feature Branch**: `029-equipment-weight-entry`

**Created**: 2026-12-09

**Status**: Clarified

**Input**: "SquadFit — Clear weight entry: equipment & one-arm (spec)", Dec 9 2026, Roshan Raj.

## Problem

The set sheet's column is just "KG". Nothing says whether 30 means one dumbbell, both, a barbell or a machine stack,
and the library lists the same movement several times (Bicep Curl, Dumbbell …, Single Arm …). Volume, PRs and raid
totals therefore mix numbers that mean different things.

**One rule**: type the number written on the equipment. The app does the multiplying.

## Clarifications

### Session 2026-12-09

- Q: Which built-ins merge? → A: Barbell Curl and EZ-Bar Curl → Bicep Curl; Single-Arm Cable Pushdown → Tricep
  Pushdown; Single Arm Dumbbell Row and Dumbbell Bent-Over Row → Barbell Row, renamed Bent-Over Row; Flat Dumbbell
  Press → Bench Press.
- Q: Should calories become volume-based? → A: No. Gym calories stay 15 kcal per ticked set; no past calorie figure
  changes.
- Q: Which raids are recounted after migration? → A: Only raids still counting (live, or ended under 12 h ago).
  Finished raids and stickers stay.

## User Scenarios & Testing

### User Story 1 - Know what to type (Priority: P1)

A member opens an exercise and sees equipment chips, one already selected, and a weight column header that says what
the number means. Volume at the bottom already counts both dumbbells.

**Independent Test**: Open Bicep Curl, tick a 15 kg × 10 dumbbell set, see "×2" and 300 kg volume.

**Acceptance Scenarios**:

1. **Given** a member who never logged Bicep Curl, **When** they open it, **Then** Dumbbell is selected, the header
   reads "KG PER DUMBBELL" and each weight shows "×2".
2. **Given** Barbell was used last time, **When** they open it again, **Then** Barbell is selected.
3. **Given** one ticked and one unticked set, **When** they switch to Cable, **Then** the ticked set keeps Dumbbell and
   the unticked one becomes Cable.
4. **Given** Lat Pulldown, **When** opened, **Then** only Cable and Machine are offered.
5. **Given** Barbell is selected, **When** they use **Plates** (bar 20 kg, 20 + 5 per side), **Then** the weight reads
   70 and the bar weight is remembered.

### User Story 2 - One arm, one exercise (Priority: P1)

Single-arm work is a toggle, not a separate exercise, and old names still find the merged exercise.

**Independent Test**: Search "single arm pushdown", land on Tricep Pushdown with Cable and One arm selected.

**Acceptance Scenarios**:

1. **Given** Dumbbell or Cable, **When** they choose One arm, **Then** the reps header reads "REPS PER ARM", weight
   shows "×1" and a 12.5 kg × 10 set adds 250 kg volume.
2. **Given** Barbell, Machine or Bodyweight, **Then** there is no arm toggle.
3. **Given** a custom exercise being created, **Then** the member picks its default equipment and whether it is
   one-arm.

### User Story 3 - PRs compare like with like (Priority: P1)

**Independent Test**: With a 30 kg barbell curl history, a 20 kg dumbbell curl is a baseline, not a PR or a miss.

**Acceptance Scenarios**:

1. **Given** history in one equipment/arm combination, **When** a set is logged in another, **Then** it is judged only
   against its own combination; the first session of a combination is a baseline.
2. **Given** a new combination, **Then** its PRs earn league points only after 3 earlier sessions of that combination.
3. **Given** a dumbbell PR, **Then** the badge compares the typed (per-dumbbell) weight.

### User Story 4 - Fix past logs once (Priority: P2)

Old logs with only one sensible equipment are fixed automatically. For the rest, the member answers one question the
first time they open that exercise.

**Independent Test**: A member with old 40 kg curls answers "Both dumbbells together" and sees 20 kg dumbbell sets.

**Acceptance Scenarios**:

1. **Given** old ambiguous logs, **When** the exercise is opened, **Then** the question shows the latest old set and
   offers Per dumbbell, Both dumbbells together, Barbell / machine, and Skip.
2. **Given** "Both dumbbells together", **Then** all their past weights for that exercise are halved (to the nearest
   0.5 kg, e.g. 37.5 → 19) and stored as Dumbbell, so past volume stays the same apart from that rounding.
3. **Given** Skip, **Then** the logs stay "unknown equipment", show in history, never count toward PRs, and the
   question is not asked again.
4. **Given** an answer or Skip, **Then** the member is never asked again for that exercise.
5. **Given** a closed league week or a finished raid, **Then** nothing in it changes.

### User Story 5 - AI coaches read weights correctly (Priority: P2)

1. **Given** an agent logs a set without equipment, **Then** the exercise's default is used.
2. **Given** an agent reads the member's context, **Then** each lift carries equipment, one-arm and volume.

### Edge Cases

- A day has both the base exercise and a merged duplicate: their sets are combined into one entry, each set keeping
  its own equipment and arm setting. If that would exceed 20 sets, the duplicate is left as it was and reported.
- Switching to One arm while Barbell is selected is impossible; switching from a one-arm Cable to Machine clears
  one-arm for the unticked sets.
- A set with unknown equipment that is already ticked keeps it when re-saved.
- A locked day shows what was stored; no chips can be changed.
- An admin-added exercise that duplicates a merged one has its days moved and is retired by the operator command.
- 0 kg Bodyweight sets add 0 volume and never make a PR (as today).

## Requirements

### Equipment and the set sheet

- **FR-001**: Every strength set MUST record equipment (Dumbbell, Barbell, Cable, Machine, Bodyweight, or unknown for
  old logs) and whether it was one-arm.
- **FR-002**: The sheet MUST show only the chips that make sense for the exercise, preselecting the member's last
  choice for it, else the exercise default.
- **FR-003**: The weight header, weight step and suffix MUST follow the chip:

  | Chip | Header | Step | Suffix |
  |---|---|---|---|
  | Dumbbell | KG PER DUMBBELL | 2.5 | ×2 (×1 one arm) |
  | Barbell | KG TOTAL (BAR + PLATES) | 2.5 | — |
  | Cable | KG ON STACK | 5 | — |
  | Machine | KG ON STACK / PLATES | 5 | — |
  | Bodyweight | ADDED KG | 2.5 | +BW |

- **FR-004**: An info button next to the header MUST give a one-line "what to type" tip for the chip.
- **FR-005**: Changing the chip or arm toggle MUST apply to unticked sets only.
- **FR-006**: The arm toggle MUST show for Dumbbell and Cable only; one-arm changes the reps header to REPS PER ARM
  and one row means both arms done.
- **FR-007**: Barbell MUST offer an optional Plates helper: bar 20 / 15 / 10 kg (remembered on the device) plus plates
  per side, filling the weight.
- **FR-008**: "Last:" MUST include the equipment format (e.g. "15 kg ×2 · 10", "30 kg bar · 8"), and history, day
  cards and share cards MUST show one-arm sets plainly ("(one arm) · 12.5 kg · 10/arm").

### Volume, PRs, league, raid

- **FR-009**: Volume per ticked set: Dumbbell both arms kg × 2 × reps; Dumbbell or Cable one arm kg × reps × 2;
  everything else (Barbell, Cable or Machine both arms, Bodyweight added kg, unknown) kg × reps. Every volume figure
  in the product (day, profile, share, raid, weight lifted, AI) MUST use this one rule and show it live on the sheet.
- **FR-010**: Weights MUST be stored as typed; volume is always derived by the app.
- **FR-011**: PRs, "lifts improved", estimated strength and the unusual-jump hold MUST be tracked per exercise +
  equipment + arm setting. Unknown equipment never counts toward any of them.
- **FR-012**: Squad lift figures for the built-in big lifts (Big 3, clubs, PR jump) MUST use Barbell, both arms
  (Pull-Ups: Bodyweight).
- **FR-013**: League points still never use kg; a combination needs its own 3-session baseline before its PRs earn
  points.
- **FR-014**: Gym calories MUST NOT change (15 kcal per ticked set).

### Library and merging

- **FR-015**: Each library exercise has the equipment it offers, a default, and old names (aliases). The merges in
  Clarifications apply; movements that really differ stay separate.
- **FR-016**: Searching an old name MUST find the merged exercise and preselect that name's equipment and arm setting.
- **FR-017**: A member's own exercise whose name is a duplicate of a library exercise plus an arm or equipment word
  ("Single arm Lat Pulldown") MUST be merged into it with that setting. Other own exercises keep working.
- **FR-018**: Merging and automatic migration MUST be previewable by the operator before anything is written, and
  safe to run twice.

### Past logs

- **FR-019**: Old logs of exercises with one sensible equipment MUST be assigned it automatically; old "Single Arm …"
  logs become one-arm and old "Dumbbell …" logs Dumbbell.
- **FR-020**: For the remaining exercises, each member MUST be asked at most once per exercise (Story 4); the answer
  changes only their own logs.
- **FR-021**: After an answer, past volume, PRs and counting raids MUST be recalculated; closed league weeks and
  finished raids MUST NOT change. The **open** week is rebuilt from current records on
  the next save, so PR points in it can move while exercises are still being classified; the operator migrates just
  after a week closes to keep that small.

### AI and API

- **FR-022**: Workout logging by app or AI MUST accept equipment and one-arm per set and default to the exercise
  default (both arms) when absent. A request using a merged exercise's old id MUST land on the merged exercise.
- **FR-023**: The AI context MUST include each lift's equipment, one-arm flag and volume.

### Key Entities

- **Library exercise**: name, muscle group, offered equipment, default equipment, whether one-arm applies, aliases.
- **Logged set**: reps, typed kg, ticked, equipment, one-arm.
- **Own exercise**: name, group, default equipment, one-arm default.

## Success Criteria

- **SC-001**: Logging a usual session needs no extra tap compared with today.
- **SC-002**: 100% of newly ticked sets carry an equipment and arm setting.
- **SC-003**: No PR is ever awarded across two different equipment or arm settings.
- **SC-004**: A member is asked about a past exercise at most once.
- **SC-005**: No closed league week or finished raid changes.

## Assumptions

- Equipment and arm setting belong to each **set** (not only the exercise's day), because ticked sets keep their
  equipment when the chip changes.
- The member's "last choice" is the setting of their most recent logged session of that exercise.
- "Barbell / machine" stores Barbell when the exercise offers it, otherwise Machine, otherwise Cable.
- Exercises added by an admin or a member offer all five chips; the default comes from the name (admin) or the
  member's pick (own).
- Unknown-equipment sets still count their typed kg × reps toward volume, as today.
- Cardio is unaffected.
- No change to what other members can see beyond how sets are described.
