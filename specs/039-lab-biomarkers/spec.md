# Feature Specification: Lab Biomarkers

**Feature Branch**: `039-lab-biomarkers`

**Created**: 2026-12-23

**Status**: Draft

**Input**: Member request: keep a tight, private set of blood test markers that change how the AI coach programs training, cardio, deficit pace or nutrition, plus a few baseline safety markers for trendlines and optional markers for later rechecks. Compute TC/HDL and TG/HDL on the fly, never store them. Leave out urine tests, electrolytes, bilirubin breakdowns, A/G ratio and ESR.

## Clarifications

### Session 2026-12-23

- Q: Columns per marker or one record per report? → A: One record per lab report date, holding only the markers that report has, each with value and unit. Optional markers simply appear when a report has them.
- Q: Where does the marker list live? → A: In code, one catalogue listing allowed keys, unit and group (core, safety, optional). Unknown keys are refused.
- Q: Who can see the results? → A: Only the member, through their own AI agent (MCP). Never on boards, the squad, profiles, feed, share images, Wrapped or public pages.
- Q: Does the PR carry any real results? → A: No. The member logs their own values through their AI agent after deploy. Tests use made-up numbers.
- Q: Web screen? → A: Not in this feature; MCP tools only.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save a lab report through the AI agent (Priority: P1)

The member shares a blood test report with their AI agent. The agent reads it, confirms the markers with the member, and saves the report with one tool call: the draw date and only the markers the report has.

**Independent Test**: Call `log_lab_report` with a date and four markers, then `get_lab_markers`; the report comes back with the same values and units.

**Acceptance Scenarios**:

1. **Given** a report with LDL, HDL, total cholesterol, triglycerides and HbA1c, **When** the agent logs it, **Then** one report is stored for that date with those five markers in SquadFit's units.
2. **Given** a report already saved for a date, **When** the agent sends more markers for the same date, **Then** they are added (or replace the same marker) and the others stay.
3. **Given** a marker that is not on the list (e.g. sodium), a unit that isn't the marker's unit (e.g. glucose in mmol/L), a value outside the plausible range, or a date after today, **When** the agent logs it, **Then** nothing is saved and the message names the marker and the rule, never the value.
4. **Given** a report dated months ago, **When** the agent logs it, **Then** it is saved (lab reports have no 3-day edit window).

### User Story 2 - Coach from the results (Priority: P1)

The agent's daily review sees the member's latest markers, the change since the previous report and the TC/HDL and TG/HDL ratios, and adjusts cardio, deficit pace and food advice.

**Acceptance Scenarios**:

1. **Given** saved reports, **When** the agent calls `get_full_context`, **Then** `biomarkers` lists each marker's latest and previous reading and the change, plus both ratios from the newest report holding both values.
2. **Given** no reports, **Then** `biomarkers` is null.
3. **Given** two reports, **When** the agent calls `get_lab_markers` with `markers` or `since`, **Then** only those markers or reports come back, oldest first.

### User Story 3 - Fix a mistake (Priority: P2)

1. **Given** a wrong marker on a report, **When** the member asks and the agent calls `delete_lab_report` with that marker, **Then** only that marker is removed.
2. **Given** a report, **When** the agent calls `delete_lab_report` with only the date, **Then** the whole report is removed.

### Edge Cases

- The same marker twice in one call is refused.
- Two writes to the same report at once: the later one re-reads and merges (one retry), never silently dropping the first.
- A ratio needs both values from the same report; a report with HDL only does not pair with an older total cholesterol.

## Requirements *(mandatory)*

- **FR-001**: The marker catalogue is exactly: core `uric_acid`, `ldl`, `hdl`, `non_hdl`, `total_cholesterol`, `triglycerides`, `hba1c`, `fasting_glucose`; safety `creatinine`, `blood_urea`, `alt_sgpt`, `ast_sgot`, `tsh`, `t4_total`; optional `fasting_insulin`, `hs_crp`, `vitamin_d`, `vitamin_b12`, `ferritin`, `total_testosterone`, `free_t3`, `free_t4`.
- **FR-002**: Each marker has one stored unit (aliases with the same numbers are accepted) and a plausible range used only to catch typos and wrong units.
- **FR-003**: Lab reports are owner-only. Tools act only as the key's member and never take a user id; no squad, board, feed, share, public, Wrapped or admin response reads them.
- **FR-004**: TC/HDL and TG/HDL are computed on read and never stored.
- **FR-005**: Logs never contain marker values, marker keys, report dates or user ids.

## Success Criteria

- **SC-001**: A report with up to 22 markers is saved in one tool call.
- **SC-002**: Another member's key never sees, changes or removes a report (test-enforced).
