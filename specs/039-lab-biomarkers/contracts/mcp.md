# MCP contract: Lab Biomarkers (039)

All three tools act only as the key's member (a stray `userId` is dropped). Shapes: `packages/shared/src/contracts/biomarkers.ts`.

## `log_lab_report`

Input `{ date: YYYY-MM-DD, markers: [{ key, value, unit? }] (1–22) }`. `key` is one of the catalogue keys; `unit`, when sent, must be the marker's unit or an alias. Adds or replaces markers on that date's report; markers not sent stay.

Reply `{ done, report: { date, markers: [{ key, label, value, unit }] }, summary }`. Errors start "Nothing was saved." and name the marker and rule, never the value.

## `get_lab_markers`

Input `{ markers?: key[], since?: YYYY-MM-DD }`. Reply `{ today, reports: [{ date, markers }] (oldest first), summary }`.

## `delete_lab_report`

Input `{ date, markers?: key[] }`. Without `markers` (or when none would remain) the whole report is removed. Reply as `log_lab_report` with `report: null` after a whole delete. "There is no lab report on that date." when missing.

## `summary` (also `get_full_context.biomarkers`, null without reports)

```
{ reportCount, firstDate, lastDate,
  markers: [{ key, label, group, unit, latest: { date, value }, previous: { date, value } | null, change: number | null, points: [{ date, value }] }],
  ratios: { tcHdl: { value, date } | null, tgHdl: { value, date } | null } }
```
