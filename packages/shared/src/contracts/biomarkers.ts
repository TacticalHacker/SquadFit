import { z } from "zod";
import { DateSchema } from "../domain/day";
import { BIOMARKER_GROUPS, BIOMARKER_KEYS, MAX_MARKERS_PER_REPORT } from "../domain/biomarkers";

/**
 * Feature 039 input shapes (MCP only; see specs/039-lab-biomarkers/contracts/mcp.md) and the feature 044 response. Owner-only: these never appear
 * in squad, public, feed or share responses. Plausible ranges and units are checked by `MarkerCatalogue.validate`.
 */

export const BiomarkerKeySchema = z.enum(BIOMARKER_KEYS);

export const MarkerInputSchema = z.object({
  key: BiomarkerKeySchema.describe("Marker key from the SquadFit list"),
  value: z.number().describe("The value as printed on the report, in the marker's SquadFit unit"),
  unit: z.string().max(20).optional().describe("Unit as printed (optional); must match the marker's SquadFit unit"),
});

export const LabReportInputShape = {
  date: DateSchema.describe("Date of the blood draw (YYYY-MM-DD), not after today"),
  markers: z.array(MarkerInputSchema).min(1).max(MAX_MARKERS_PER_REPORT).describe("Only the markers this report has"),
};
export const LabReportInputSchema = z.strictObject(LabReportInputShape);
export type LabReportInput = z.infer<typeof LabReportInputSchema>;

export const LabReadInputShape = {
  markers: z.array(BiomarkerKeySchema).max(MAX_MARKERS_PER_REPORT).optional().describe("Limit to these markers; default all"),
  since: DateSchema.optional().describe("Only reports on or after this date (YYYY-MM-DD)"),
};
export const LabReadInputSchema = z.strictObject(LabReadInputShape);
export type LabReadInput = z.infer<typeof LabReadInputSchema>;

export const LabDeleteInputShape = {
  date: DateSchema.describe("Date of the report (YYYY-MM-DD)"),
  markers: z.array(BiomarkerKeySchema).min(1).max(MAX_MARKERS_PER_REPORT).optional().describe("Remove only these markers; without it the whole report is removed"),
};
export const LabDeleteInputSchema = z.strictObject(LabDeleteInputShape);
export type LabDeleteInput = z.infer<typeof LabDeleteInputSchema>;

const MarkerPointSchema = z.strictObject({ date: DateSchema, value: z.number() });
const RatioSchema = z.strictObject({ value: z.number(), date: DateSchema }).nullable();

/** GET /me/lab-results (feature 044): the caller's own `LabSummary`, never anyone else's. */
export const LabResultsSchema = z.strictObject({
  reportCount: z.number().int().nonnegative(),
  firstDate: DateSchema.nullable(),
  lastDate: DateSchema.nullable(),
  markers: z.array(
    z.strictObject({
      key: BiomarkerKeySchema,
      label: z.string(),
      group: z.enum(BIOMARKER_GROUPS),
      unit: z.string(),
      latest: MarkerPointSchema,
      previous: MarkerPointSchema.nullable(),
      change: z.number().nullable(),
      points: z.array(MarkerPointSchema).min(1),
    }),
  ),
  ratios: z.strictObject({ tcHdl: RatioSchema, tgHdl: RatioSchema }),
});
export type LabResults = z.infer<typeof LabResultsSchema>;
