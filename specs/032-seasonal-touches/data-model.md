# Data model: Seasonal touches (feature 032)

**No server data.** No DynamoDB items, API fields, MCP fields or migrations. Nothing about the season is
stored on or sent to the server.

## Season (derived, pure)

`seasonFor(date)` in `packages/shared/src/domain/season.ts`; input = member-local `YYYY-MM-DD`.

| Field | Type | Rule |
|---|---|---|
| `phase` | `"christmas" \| "new_year" \| null` | 12-01…12-26 → `christmas`; 12-27…12-31 and 01-01 → `new_year`; else `null` |
| `greeting` | `SeasonGreeting \| null` | `null` when `phase` is `null` |

`SeasonGreeting` (one of):

| `kind` | When | Fields |
|---|---|---|
| `christmas` | 12-24, 12-25 | — |
| `year_end` | 12-31 | `year` (that date's year) |
| `new_year` | 01-01 | `year` (that date's year) |
| `countdown` | every other season day | `year`, `daysLeft` = days from the date to 31 Dec of that year (≥ 1) |

Examples: `2026-11-30` → off · `2026-12-11` → christmas, countdown 20 / 2026 · `2026-12-25` → christmas,
christmas · `2026-12-27` → new_year, countdown 4 · `2026-12-31` → new_year, year_end 2026 ·
`2027-01-01` → new_year, new_year 2027 · `2027-01-02` → off.

## Device-only flags (`localStorage`)

| Key | Value | Written when | Effect |
|---|---|---|---|
| `sf:season:v1:<username>:<date>` | `"1"` | member hides the greeting | greeting hidden for that local day |

`<date>` is the member's local today from the server. Blocked or full storage is ignored (the greeting or
snowfall can show again). Old keys are tiny and harmless; no cleanup.
