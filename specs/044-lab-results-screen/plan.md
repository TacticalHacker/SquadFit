# Implementation Plan: Lab Results Screen (044)

## Summary

One read-only route, `GET /me/lab-results`, returning feature 039's `LabSummary`, and one page, `/settings/lab-results`. Nothing new is stored.

## Constitution Check

- I: this folder. II: strict `LabResultsSchema` in `@calci/shared`, parsed at both ends.
- III: trends and changes already come from the tested `LabSummaryBuilder`; tests added for owner-only access and the chart's point math.
- IV: the route joins the existing `me-get` function (`.also`), +1 resource (412 of 500), no new function.
- VI: owner-only; the caller comes from the verified token and the route takes no id. No amendment.
- VII: no chart library, no client JavaScript (`<details>` and server-rendered SVG).

## Structure

| File | What |
|---|---|
| `packages/shared/src/contracts/biomarkers.ts` | `LabResultsSchema` |
| `services/api/src/handlers/me-lab-results-get.ts` | thin handler over `LabReportService` |
| `services/api/src/handlers/me-get.ts`, `infra/lib/api-stack.ts` | dispatch and route |
| `apps/web/src/lib/lab-trend.ts` | `LabTrendLine`: readings → chart points |
| `apps/web/src/lib/plain.ts` | `LAB_COPY`, sections and formatters |
| `apps/web/src/components/lab-results.tsx` | the screen |
| `apps/web/src/app/(app)/settings/lab-results/page.tsx`, `settings/page.tsx` | page and link |

## Rollout

Deploy the API first, then the web (the page needs the route). No backfill.
