# Data Model: Lab Biomarkers (039)

Single table (`pk`/`sk`). One new item type; no GSI attributes, so no squad, feed or board query can reach it.

## Lab report (new)

| Attribute | Value |
|---|---|
| `pk` | `USER#<sub>` |
| `sk` | `LABREPORT#<date>` |
| `userId` | `<sub>` |
| `date` | blood draw date `YYYY-MM-DD` (2000-01-01 … today in the member's timezone) |
| `markers` | map `<marker key>` → `{ value: number (≤ 3 decimals), unit: string (the catalogue unit) }`, only the markers that report has |
| `createdAt` | ISO instant of the first save |
| `updatedAt` | ISO instant of the last save, strictly increasing |

- Writes are a full put: new report `attribute_not_exists(sk)`, change `updatedAt = :prev`. On a lost condition the service re-reads, merges and tries once more.
- Ratios (`tc_hdl_ratio`, `tg_hdl_ratio`) are not attributes; they are computed on read.

### Access patterns

| Need | Operation |
|---|---|
| One report | `Get pk, LABREPORT#<date>` |
| All reports (summary, read tool, full context) | `Query pk = USER#<sub> AND begins_with(sk, LABREPORT#)` (paged) |
| Save | `Put` with the condition above |
| Delete | `Delete pk, LABREPORT#<date>` (idempotent) |
