# Feature Specification: More fasting plans (13:11 and Daily fast)

**Feature Branch**: `033-fasting-plans`

**Created**: 2026-12-15

**Status**: Draft

**Input**: Member request (Smrati): "fasting tracker should have 14:10, 13:11, 16:8, daily fast. Daily fast means a fast a day with the window selected by the user; once the user ends it, it counts for that day only, even if they end it late the next day." Builds on the fasting tracker already on `main` (Settings → Fasting, derived from meal log times).

## Clarifications

### Session 2026-12-15

- Q: Keep 18:6? → A: Yes. This only adds plans; nothing is removed.
- Q: How long can a Daily fast be? → A: 12–20 h in whole hours, default 16. 20 h is the tracker's existing cap (the card stops counting there and longer fasts are never celebrated).
- Q: Which day does a fast count for? → A: Daily fast: the local day it **started**. Fixed plans keep the existing rule (the day it ended).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pick 13:11 (Priority: P1)

In Settings → Fasting the plan control offers **13:11 | 14:10 | 16:8 | 18:6 | Daily**. Choosing 13:11 sets a 13 h fast and an 11 h eating window; everything else works as for the other fixed plans.

### User Story 2 - Daily fast with my own length (Priority: P1)

Choosing **Daily** shows a "Fasting hours" stepper (12–20 h). The eating window is the rest of the day (24 − hours). The card and sheet show "Daily · 18h".

**Acceptance Scenarios**:

1. **Given** Daily at 18 h and a last meal at 20:00 on 9 Dec, **When** the member eats at 14:10 on 10 Dec, **Then** the fast (18 h 10 m) reached the plan and counts for **9 Dec**.
2. **Given** the member switches from Daily to 16:8 and back, **Then** their Daily hours are kept.
3. A Daily length outside 12–20 h is refused (400).
4. An older client that sends settings without `dailyHours` leaves the saved hours unchanged.

### Edge Cases

- One fast per day for Daily: hits are a set of dates, so two fasts started the same day count once.
- The opt-in squad marker ("fasting today") uses the same day rule: a Daily fast that started yesterday doesn't mark today.

## Requirements *(mandatory)*

- **FR-001**: `FASTING_PLANS` = `13:11, 14:10, 16:8, 18:6, daily`.
- **FR-002**: Profile gains optional `fastingDailyHours` (12–20, default 16); `OwnProfile.fasting.dailyHours`; `PUT /me/targets { fasting }` takes optional `dailyHours`.
- **FR-003**: Every plan resolves to fasting:eating hours (`fastingRatio`); all timeline math takes that ratio.
- **FR-004**: Window hits (`last7Hit`, Monday recap, squad marker) count Daily fasts by start day (`hitDayOf`), fixed plans by end day.
- **FR-005**: No new routes, items or squad exposure; constitution VI unchanged.

## Success Criteria *(mandatory)*

- **SC-001**: Existing fasting behaviour for 14:10 / 16:8 / 18:6 is unchanged (existing tests pass; one assertion gains `dailyHours: 16`).
- **SC-002**: `pnpm check`, `pnpm synth` and the web build pass.
