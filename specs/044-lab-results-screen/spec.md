# Feature Specification: Lab Results Screen

**Feature Branch**: `044-lab-results-screen`

**Created**: 2026-12-25

**Status**: Draft

**Input**: Member request: "make a private screen so I can see it.. maybe future tests will be added too.. the trends can be seen later on perhaps", and "make the UI look good".

## Clarifications

### Session 2026-12-25

Offered to the member as recommended defaults; they answered with the design request and no objection, so the defaults stand.

- Q: Can tests be added on the screen? → A: No, view only. Reports still come in through the member's connected AI (feature 039).
- Q: Does the screen mark values high or low? → A: No. Usual adult ranges are shown as text (FR-009), but values are never judged: ranges differ by lab, sex and age.
- Q: Where does it live? → A: Its own page, opened from Settings.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See my latest results (Priority: P1)

A member opens Settings, taps **Lab results** and sees every saved marker with its latest value, unit and test date, grouped by what it is about (cholesterol, blood sugar, kidneys, liver, thyroid, vitamins and hormones).

**Why this priority**: Results saved by the AI can't be seen anywhere in the app today.

**Independent Test**: Save one report through the AI, open the page and compare every value with the report.

**Acceptance Scenarios**:

1. **Given** one saved report, **When** the member opens the page, **Then** each marker on it shows its exact stored value and unit, with the test date, and no empty charts.
2. **Given** a marker that was not on the newest report, **Then** its row says which date its value is from.
3. **Given** no reports, **Then** the page explains how to add one and links to "Connect your AI".

---

### User Story 2 - See how a marker moves (Priority: P2)

After a second test, the member sees the change since the previous reading on each row, a small trend line, and can open the row for a larger chart and every past reading.

**Why this priority**: Needs two tests, so it matters from the next report on.

**Independent Test**: Save two reports with a shared marker; the row shows the change and opens to both readings.

**Acceptance Scenarios**:

1. **Given** two or more readings of a marker, **Then** its row shows the change with the previous date, in neutral colours (up is neither good nor bad).
2. **Given** an opened row, **Then** all readings are listed newest first, and points on the chart are spaced by real time between tests.

### Edge Cases

- All readings equal: a flat, centred line and "Same as <date>".
- Small values (0.94, 7.42) keep their stored decimals; they are never rounded for display.
- Another member's page: there is none. The route takes no member id.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Members MUST be able to open a Lab results page from Settings.
- **FR-002**: The page MUST show, for every marker with a reading, the latest value and unit exactly as stored.
- **FR-003**: With two or more readings, a marker MUST show the change since the previous one, a trend line and, when opened, every reading.
- **FR-004**: Results MUST be readable only by their owner; no squad, feed, share, public, Wrapped or admin view may include them.
- **FR-005**: The page MUST NOT label values as high, low, good or bad, and MUST say that the range on the member's own report comes first.
- **FR-009**: Every marker MUST show its usual adult range, for men and women separately where they differ; a ratio with no agreed range says so. (Added after the member asked for normal values.)
- **FR-006**: The page MUST work at 360 px wide, with a keyboard and with a screen reader.
- **FR-008**: Every marker and ratio MUST show a short, always visible note saying in everyday words what it is, for someone with no medical background; the note describes the marker, never the member's value.
- **FR-007**: Values, marker names and dates MUST never be logged.

### Key Entities

- **Lab report**, **marker trend**: as in feature 039. Nothing new is stored.

## Success Criteria *(mandatory)*

- **SC-001**: A member reaches their results in two taps from any main screen.
- **SC-002**: Every displayed value equals the stored one.
- **SC-003**: No member can retrieve another member's results.

## Assumptions

- Correcting or deleting a result stays with the connected AI.
