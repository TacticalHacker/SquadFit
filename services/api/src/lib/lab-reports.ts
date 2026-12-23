import {
  LabSummaryBuilder,
  MARKER_CATALOGUE,
  OLDEST_LAB_DATE,
  type BiomarkerKey,
  type LabDeleteInput,
  type LabReadInput,
  type LabReportInput,
  type LabSummary,
  type MarkerCatalogue,
} from "@calci/shared";
import type { LabReportItem, LabReportRepo } from "./lab-report-repo";

/**
 * Feature 039: the only read and write path for lab reports. Owner-only: every method takes the caller's own user id
 * (the MCP key's member) and never another member's.
 *
 * Log lines start with `[lab-reports]` and wrap every dynamic value in [ ]. They carry counts and timings only:
 * never marker values, keys, dates or user ids.
 */

export interface LineLogger {
  info(line: string): void;
  error(line: string): void;
}

export const consoleLineLogger: LineLogger = {
  info: (line) => console.log(line),
  error: (line) => console.error(line),
};

export type LabWriteResult =
  | { ok: true; summary: LabSummary; report: LabReportItem | null }
  | { ok: false; code: "VALIDATION_FAILED" | "CONFLICT" | "NOT_FOUND"; message: string };

const TAG = "[lab-reports]";

export class LabReportService {
  private readonly summaries: LabSummaryBuilder;

  constructor(
    private readonly repo: LabReportRepo,
    private readonly catalogue: MarkerCatalogue = MARKER_CATALOGUE,
    private readonly now: () => Date = () => new Date(),
    private readonly log: LineLogger = consoleLineLogger,
  ) {
    this.summaries = new LabSummaryBuilder(catalogue);
  }

  /**
   * Adds or replaces markers on the report for `input.date` (`today` = the member's local date). Markers already on
   * that report and not sent stay as they are. One retry when another write lands in between.
   */
  async logReport(userId: string, today: string, input: LabReportInput): Promise<LabWriteResult> {
    const started = Date.now();
    const dateProblem = this.dateProblem(input.date, today);
    if (dateProblem) return { ok: false, code: "VALIDATION_FAILED", message: dateProblem };
    const checked = this.catalogue.validate(input.markers);
    if (!checked.ok) return { ok: false, code: "VALIDATION_FAILED", message: checked.problems.join("; ") };

    for (let attempt = 1; attempt <= 2; attempt++) {
      const existing = await this.repo.get(userId, input.date);
      const nowIso = this.now().toISOString();
      const item: LabReportItem = {
        userId,
        date: input.date,
        markers: { ...(existing?.markers ?? {}), ...checked.markers },
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: this.nextUpdatedAt(nowIso, existing?.updatedAt),
      };
      if (await this.repo.save(item, existing?.updatedAt ?? null)) {
        const summary = await this.summary(userId);
        this.log.info(`${TAG} saved report with [${Object.keys(checked.markers).length}] markers sent, [${Object.keys(item.markers).length}] on report, attempt [${attempt}] in [${Date.now() - started}]ms`);
        return { ok: true, summary, report: item };
      }
    }
    this.log.error(`${TAG} save lost to a concurrent write after [2] attempts in [${Date.now() - started}]ms`);
    return { ok: false, code: "CONFLICT", message: "The report changed while saving. Read it again and retry." };
  }

  /** Removes listed markers from one report, or the whole report when none are listed (or none would remain). */
  async deleteReport(userId: string, input: LabDeleteInput): Promise<LabWriteResult> {
    const started = Date.now();
    for (let attempt = 1; attempt <= 2; attempt++) {
      const existing = await this.repo.get(userId, input.date);
      if (!existing) return { ok: false, code: "NOT_FOUND", message: "There is no lab report on that date." };
      const remaining = this.without(existing, input.markers ?? []);
      if (Object.keys(remaining).length === 0) {
        await this.repo.delete(userId, input.date);
        this.log.info(`${TAG} deleted report, attempt [${attempt}] in [${Date.now() - started}]ms`);
        return { ok: true, summary: await this.summary(userId), report: null };
      }
      const item: LabReportItem = { ...existing, markers: remaining, updatedAt: this.nextUpdatedAt(this.now().toISOString(), existing.updatedAt) };
      if (await this.repo.save(item, existing.updatedAt)) {
        this.log.info(`${TAG} removed [${input.markers?.length ?? 0}] markers, [${Object.keys(remaining).length}] left, attempt [${attempt}] in [${Date.now() - started}]ms`);
        return { ok: true, summary: await this.summary(userId), report: item };
      }
    }
    this.log.error(`${TAG} delete lost to a concurrent write after [2] attempts in [${Date.now() - started}]ms`);
    return { ok: false, code: "CONFLICT", message: "The report changed while saving. Read it again and retry." };
  }

  /** Reports (oldest first) and the trend summary, optionally limited to markers and a start date. */
  async read(userId: string, input: LabReadInput): Promise<{ reports: LabReportItem[]; summary: LabSummary }> {
    const started = Date.now();
    const only = input.markers ?? [];
    const all = await this.repo.list(userId);
    const reports = all
      .filter((r) => input.since === undefined || r.date >= input.since)
      .map((r) => (only.length > 0 ? { ...r, markers: this.only(r, only) } : r))
      .filter((r) => Object.keys(r.markers).length > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    const summary = this.summaries.build(reports, only);
    this.log.info(`${TAG} read [${reports.length}] of [${all.length}] reports in [${Date.now() - started}]ms`);
    return { reports, summary };
  }

  /** Trend summary over every report, for `get_full_context`; null when the member has none. */
  async coachSummary(userId: string): Promise<LabSummary | null> {
    const summary = await this.summary(userId);
    return summary.reportCount > 0 ? summary : null;
  }

  private async summary(userId: string): Promise<LabSummary> {
    return this.summaries.build(await this.repo.list(userId));
  }

  private dateProblem(date: string, today: string): string | null {
    if (date > today) return "date: a lab report can't be dated after today";
    if (date < OLDEST_LAB_DATE) return `date: must be on or after ${OLDEST_LAB_DATE}`;
    return null;
  }

  /** Strictly later than the stored value, so the conditional write always sees a change. */
  private nextUpdatedAt(nowIso: string, previous: string | undefined): string {
    if (previous === undefined || nowIso > previous) return nowIso;
    return new Date(new Date(previous).getTime() + 1).toISOString();
  }

  private only(report: LabReportItem, keys: readonly BiomarkerKey[]): LabReportItem["markers"] {
    const out: LabReportItem["markers"] = {};
    for (const key of keys) {
      const reading = report.markers[key];
      if (reading) out[key] = reading;
    }
    return out;
  }

  private without(report: LabReportItem, keys: readonly BiomarkerKey[]): LabReportItem["markers"] {
    if (keys.length === 0) return {};
    const out: LabReportItem["markers"] = { ...report.markers };
    for (const key of keys) delete out[key];
    return out;
  }
}
