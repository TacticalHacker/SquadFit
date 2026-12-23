# Implementation Plan: Lab Biomarkers (039)

## Summary

Private lab reports for the member's AI coach, MCP only. One item per report date on the member's own partition; a marker catalogue in shared code; three MCP tools; `get_full_context.biomarkers` with ratios computed on read.

## Constitution Check

- I Spec-driven: this folder.
- II Type safety: zod input shapes in `@calci/shared`, used by the MCP tools.
- III Test-first domain: `MarkerCatalogue` and `LabSummaryBuilder` are pure and tested (`packages/shared/test/biomarkers.test.ts`).
- IV Serverless/IaC: no infra change; the existing MCP function already writes to the table. No new function or route (Api stack budget unchanged).
- V Server-authoritative: dates checked against the member's timezone (`today` from the MCP context).
- VI Members-only visibility: nothing is shown to anyone but the member; no change to what the squad sees, so no amendment.
- VII Simplicity: no web screen, no HTTP route, no new table.

## Structure

| File | What |
|---|---|
| `packages/shared/src/domain/biomarkers.ts` | `BIOMARKER_KEYS`, `MarkerCatalogue` / `MARKER_CATALOGUE`, `LabSummaryBuilder` |
| `packages/shared/src/contracts/biomarkers.ts` | MCP input shapes |
| `services/api/src/lib/lab-report-repo.ts` | `LabReportRepo`, `DynamoLabReportRepo` |
| `services/api/src/lib/lab-reports.ts` | `LabReportService` (only read/write path, logging) |
| `services/api/src/lib/mcp/lab-reports.ts` | the three tools |
| `services/api/src/lib/mcp/tools.ts` | `get_full_context.biomarkers` |

Classes take their dependencies through the constructor (repo, catalogue, clock, logger) so tests pass in-memory fakes.

## Rollout

Deploy the Api stack as usual. No backfill. The member then logs their reports through their AI agent.
