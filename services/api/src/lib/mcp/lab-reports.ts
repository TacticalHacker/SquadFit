import {
  LabDeleteInputSchema,
  LabDeleteInputShape,
  LabReadInputSchema,
  LabReadInputShape,
  LabReportInputSchema,
  LabReportInputShape,
  MARKER_CATALOGUE,
  type LabSummary,
  type MarkerCatalogue,
} from "@calci/shared";
import { LabReportService, type LabWriteResult } from "../lab-reports";
import type { LabReportItem } from "../lab-report-repo";
import { describeIssues, fail, stripUnknown, type Tool, type ToolContext, type ToolResult } from "./types";

/**
 * Feature 039: the member's own lab reports for their AI agent. Tools never take a user id; values are never logged.
 * The only other reader is the owner's own `GET /me/lab-results` (feature 044): no squad, board, feed, share or public route.
 */

/** Builds the service for one call from the call's dependencies. */
export class LabReportServiceFactory {
  constructor(private readonly catalogue: MarkerCatalogue = MARKER_CATALOGUE) {}

  forContext(ctx: ToolContext): LabReportService {
    return new LabReportService(ctx.deps.labReports, this.catalogue, ctx.deps.now);
  }

  /** Every marker as "key (unit, group)", comma-separated, for tool descriptions. */
  markerList(): string {
    return this.catalogue
      .all()
      .map((d) => `${d.key} (${d.unit}, ${d.group})`)
      .join(", ");
  }
}

/** Shared JSON shape of every lab tool reply. */
export class LabReplyWriter {
  constructor(private readonly catalogue: MarkerCatalogue = MARKER_CATALOGUE) {}

  summary(summary: LabSummary, extra: Record<string, unknown> = {}): string {
    return JSON.stringify({ ...extra, summary });
  }

  reports(reports: readonly LabReportItem[]): { date: string; markers: { key: string; label: string; value: number; unit: string }[] }[] {
    return reports.map((r) => ({
      date: r.date,
      markers: this.catalogue
        .all()
        .flatMap((d) => {
          const reading = r.markers[d.key];
          return reading ? [{ key: d.key, label: d.label, value: reading.value, unit: reading.unit }] : [];
        }),
    }));
  }

  write(result: LabWriteResult, doneLine: string): ToolResult {
    if (!result.ok) return fail(`Nothing was saved. ${result.message}`);
    return { text: this.summary(result.summary, { done: doneLine, report: result.report ? this.reports([result.report])[0] : null }) };
  }
}

export class LogLabReportTool implements Tool {
  readonly name = "log_lab_report";
  readonly shape = LabReportInputShape;
  readonly annotations = { title: "Log lab report", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  readonly description: string;

  constructor(
    private readonly services: LabReportServiceFactory,
    private readonly replies: LabReplyWriter,
  ) {
    this.description =
      "Saves blood test results for the member from one lab report (one blood draw date). Send only the markers the report has, each with its value in SquadFit's unit; " +
      "convert first if the report uses another unit (e.g. mmol/L). Markers already saved for that date and not sent stay as they are; sending a marker again replaces it. " +
      "Private to the member: never shown to the squad. Only these markers are accepted (anything else, like electrolytes or urine tests, is refused): " +
      `${services.markerList()}. Don't store ratios; the app computes TC/HDL and TG/HDL. Ask the member before saving numbers you read from a document. Returns the member's lab summary.`;
  }

  async run(args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const parsed = LabReportInputSchema.safeParse(stripUnknown(args, this.shape));
    if (!parsed.success) return fail(`Nothing was saved. ${describeIssues(parsed.error)}`);
    const result = await this.services.forContext(ctx).logReport(ctx.userId, ctx.today, parsed.data);
    return this.replies.write(result, `Lab report for ${parsed.data.date} saved.`);
  }
}

export class GetLabMarkersTool implements Tool {
  readonly name = "get_lab_markers";
  readonly shape = LabReadInputShape;
  readonly annotations = { title: "Read lab markers", readOnlyHint: true, openWorldHint: false };
  readonly description =
    "Returns the member's own blood test results: every report (date and markers with value and unit, oldest first) and a summary with each marker's latest value, previous value and change, " +
    "plus TC/HDL and TG/HDL ratios computed from the newest report that has both. Use it to shape training (cardio, deficit pace) and nutrition advice; this is coaching, not medical advice. " +
    "Optional filters: markers (keys) and since (YYYY-MM-DD).";

  constructor(
    private readonly services: LabReportServiceFactory,
    private readonly replies: LabReplyWriter,
  ) {}

  async run(args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const parsed = LabReadInputSchema.safeParse(stripUnknown(args, this.shape));
    if (!parsed.success) return fail(describeIssues(parsed.error));
    const { reports, summary } = await this.services.forContext(ctx).read(ctx.userId, parsed.data);
    return { text: this.replies.summary(summary, { today: ctx.today, reports: this.replies.reports(reports) }) };
  }
}

export class DeleteLabReportTool implements Tool {
  readonly name = "delete_lab_report";
  readonly shape = LabDeleteInputShape;
  readonly annotations = { title: "Delete lab report", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
  readonly description =
    "Removes the member's lab report for a date, or only the listed markers from it (e.g. a value saved by mistake). Only when the member asks. Returns the member's lab summary.";

  constructor(
    private readonly services: LabReportServiceFactory,
    private readonly replies: LabReplyWriter,
  ) {}

  async run(args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const parsed = LabDeleteInputSchema.safeParse(stripUnknown(args, this.shape));
    if (!parsed.success) return fail(`Nothing was removed. ${describeIssues(parsed.error)}`);
    const result = await this.services.forContext(ctx).deleteReport(ctx.userId, parsed.data);
    if (!result.ok) return fail(`Nothing was removed. ${result.message}`);
    return this.replies.write(result, result.report ? `Markers removed from the ${parsed.data.date} report.` : `Lab report for ${parsed.data.date} removed.`);
  }
}

const services = new LabReportServiceFactory();
const replies = new LabReplyWriter();

export const labReportTools: readonly Tool[] = [new LogLabReportTool(services, replies), new GetLabMarkersTool(services, replies), new DeleteLabReportTool(services, replies)];

/** For `get_full_context`: the member's lab summary, or null without reports. */
export const labReportServices = services;
