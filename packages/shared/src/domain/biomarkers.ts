/**
 * Feature 039: private lab biomarkers. Owner-only everywhere: never on boards, squad, public, feed or share views.
 *
 * A lab report is one blood draw (one date) holding only the markers that report has. The catalogue below is the
 * whole list of markers SquadFit accepts: the ones that change how the AI coach programs training, cardio, deficit
 * pace or nutrition, a few safety baselines for trendlines, and optional markers for later rechecks. Anything else
 * (electrolytes, urine details, bilirubin breakdowns, ESR, …) is rejected on purpose.
 *
 * Ratios (TC/HDL, TG/HDL) are never stored: `LabSummaryBuilder` computes them on read.
 */

export const BIOMARKER_GROUPS = ["core", "safety", "optional"] as const;
export type BiomarkerGroup = (typeof BIOMARKER_GROUPS)[number];

export const BIOMARKER_KEYS = [
  // core: change how the coach programs a cut
  "uric_acid",
  "ldl",
  "hdl",
  "non_hdl",
  "total_cholesterol",
  "triglycerides",
  "hba1c",
  "fasting_glucose",
  // safety: baselines for trendlines (kidney, liver, thyroid)
  "creatinine",
  "blood_urea",
  "alt_sgpt",
  "ast_sgot",
  "tsh",
  "t4_total",
  // optional: future rechecks
  "fasting_insulin",
  "hs_crp",
  "vitamin_d",
  "vitamin_b12",
  "ferritin",
  "total_testosterone",
  "free_t3",
  "free_t4",
] as const;
export type BiomarkerKey = (typeof BIOMARKER_KEYS)[number];

/** Most markers one report may carry (the catalogue size). */
export const MAX_MARKERS_PER_REPORT = BIOMARKER_KEYS.length;
/** Reports are lab dates, not daily logs: anything from 2000 on, never after today. */
export const OLDEST_LAB_DATE = "2000-01-01";

export interface BiomarkerDefinition {
  key: BiomarkerKey;
  label: string;
  group: BiomarkerGroup;
  /** The one unit SquadFit stores this marker in. */
  unit: string;
  /** Other spellings of the same unit (same numbers), compared after `normalizeUnit`. */
  unitAliases: readonly string[];
  /** Plausible range, only to catch typos and wrong units; not a clinical reference range. */
  min: number;
  max: number;
  /** One line for the AI coach: why this marker matters for training and food. */
  coachUse: string;
}

export interface MarkerReading {
  value: number;
  unit: string;
}

/** What a caller sends for one marker; `unit` is optional and must match the catalogue unit when given. */
export interface MarkerInput {
  key: BiomarkerKey;
  value: number;
  unit?: string | undefined;
}

export type MarkerValidation =
  | { ok: true; markers: Partial<Record<BiomarkerKey, MarkerReading>> }
  | { ok: false; problems: string[] };

/** One stored report as the domain sees it. */
export interface LabReport {
  date: string;
  markers: Partial<Record<BiomarkerKey, MarkerReading>>;
  updatedAt: string;
}

const DEFINITIONS: readonly BiomarkerDefinition[] = [
  { key: "uric_acid", label: "Uric acid", group: "core", unit: "mg/dL", unitAliases: [], min: 0.5, max: 20, coachUse: "High: avoid crash deficits, push hydration, flag high-purine meals." },
  { key: "ldl", label: "LDL cholesterol", group: "core", unit: "mg/dL", unitAliases: [], min: 10, max: 500, coachUse: "High: steer meals toward less saturated fat and more soluble fibre." },
  { key: "hdl", label: "HDL cholesterol", group: "core", unit: "mg/dL", unitAliases: [], min: 5, max: 200, coachUse: "Low: keep Zone 2 cardio in every week, not optional." },
  { key: "non_hdl", label: "Non-HDL cholesterol", group: "core", unit: "mg/dL", unitAliases: [], min: 10, max: 600, coachUse: "Overall atherogenic cholesterol; track alongside LDL." },
  { key: "total_cholesterol", label: "Total cholesterol", group: "core", unit: "mg/dL", unitAliases: [], min: 50, max: 700, coachUse: "Used for the TC/HDL ratio." },
  { key: "triglycerides", label: "Triglycerides", group: "core", unit: "mg/dL", unitAliases: [], min: 10, max: 5000, coachUse: "Carb tolerance; used for the TG/HDL ratio." },
  { key: "hba1c", label: "HbA1c", group: "core", unit: "%", unitAliases: [], min: 3, max: 20, coachUse: "3-month glucose control; watch the trend across a cut." },
  { key: "fasting_glucose", label: "Fasting glucose", group: "core", unit: "mg/dL", unitAliases: [], min: 20, max: 600, coachUse: "Read with HbA1c for insulin sensitivity." },
  { key: "creatinine", label: "Creatinine", group: "safety", unit: "mg/dL", unitAliases: [], min: 0.1, max: 20, coachUse: "Kidney baseline for high protein and creatine." },
  { key: "blood_urea", label: "Blood urea", group: "safety", unit: "mg/dL", unitAliases: [], min: 1, max: 300, coachUse: "Kidney baseline; rises with protein intake and low water." },
  { key: "alt_sgpt", label: "ALT (SGPT)", group: "safety", unit: "U/L", unitAliases: ["iu/l"], min: 1, max: 5000, coachUse: "Liver baseline; hard lifting 24-48 h before the draw can bump it, so don't overreact." },
  { key: "ast_sgot", label: "AST (SGOT)", group: "safety", unit: "U/L", unitAliases: ["iu/l"], min: 1, max: 5000, coachUse: "Liver baseline; hard lifting 24-48 h before the draw can bump it, so don't overreact." },
  { key: "tsh", label: "TSH", group: "safety", unit: "µIU/mL", unitAliases: ["miu/l"], min: 0.001, max: 150, coachUse: "Thyroid baseline for metabolic pace." },
  { key: "t4_total", label: "Total T4", group: "safety", unit: "µg/dL", unitAliases: ["mcg/dl"], min: 0.5, max: 30, coachUse: "Thyroid baseline for metabolic pace." },
  { key: "fasting_insulin", label: "Fasting insulin", group: "optional", unit: "µIU/mL", unitAliases: ["miu/l"], min: 0.1, max: 500, coachUse: "Early insulin resistance, before glucose rises." },
  { key: "hs_crp", label: "hs-CRP", group: "optional", unit: "mg/L", unitAliases: [], min: 0, max: 300, coachUse: "Inflammation and recovery." },
  { key: "vitamin_d", label: "Vitamin D (25-OH)", group: "optional", unit: "ng/mL", unitAliases: [], min: 1, max: 200, coachUse: "Low levels can mean flat energy and slow recovery." },
  { key: "vitamin_b12", label: "Vitamin B12", group: "optional", unit: "pg/mL", unitAliases: [], min: 50, max: 5000, coachUse: "Low levels can mean flat energy." },
  { key: "ferritin", label: "Ferritin", group: "optional", unit: "ng/mL", unitAliases: ["ug/l"], min: 1, max: 5000, coachUse: "Iron stores; low often shows as flat gym energy and sluggish recovery." },
  { key: "total_testosterone", label: "Total testosterone", group: "optional", unit: "ng/dL", unitAliases: [], min: 1, max: 3000, coachUse: "Only if energy or fat loss stalls during a long cut." },
  { key: "free_t3", label: "Free T3", group: "optional", unit: "pg/mL", unitAliases: [], min: 0.5, max: 30, coachUse: "Only if energy or fat loss stalls during a long cut." },
  { key: "free_t4", label: "Free T4", group: "optional", unit: "ng/dL", unitAliases: [], min: 0.1, max: 10, coachUse: "Only if energy or fat loss stalls during a long cut." },
];

/** "µIU/mL", "μIU/ml" and "uIU/mL" are the same unit; compare lowercased, without spaces, with micro as "u". */
export function normalizeUnit(unit: string): string {
  return unit.trim().toLowerCase().replace(/[µμ]/g, "u").replace(/\s+/g, "");
}

/** Stored values keep at most 3 decimals. */
function roundValue(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** The list of markers SquadFit accepts, with their units and plausible ranges. */
export class MarkerCatalogue {
  private readonly byKey: ReadonlyMap<string, BiomarkerDefinition>;

  constructor(private readonly definitions: readonly BiomarkerDefinition[] = DEFINITIONS) {
    this.byKey = new Map(definitions.map((d) => [d.key, d]));
  }

  all(): readonly BiomarkerDefinition[] {
    return this.definitions;
  }

  get(key: string): BiomarkerDefinition | undefined {
    return this.byKey.get(key);
  }

  isKnown(key: string): key is BiomarkerKey {
    return this.byKey.has(key);
  }

  /** True when `unit` is this marker's unit or one of its aliases. */
  acceptsUnit(def: BiomarkerDefinition, unit: string): boolean {
    const given = normalizeUnit(unit);
    return given === normalizeUnit(def.unit) || def.unitAliases.some((a) => normalizeUnit(a) === given);
  }

  /**
   * Checks every marker of one report. Unknown keys, wrong units, values outside the plausible range and repeated
   * keys are all refused together. Messages name the marker and the rule, never the value sent.
   */
  validate(inputs: readonly MarkerInput[]): MarkerValidation {
    const problems: string[] = [];
    const markers: Partial<Record<BiomarkerKey, MarkerReading>> = {};
    if (inputs.length === 0) return { ok: false, problems: ["markers: send at least one marker"] };
    for (const input of inputs) {
      const def = this.get(input.key);
      if (!def) {
        problems.push(`${input.key}: not a SquadFit marker`);
        continue;
      }
      if (markers[def.key]) {
        problems.push(`${def.key}: listed more than once`);
        continue;
      }
      if (input.unit !== undefined && !this.acceptsUnit(def, input.unit)) {
        problems.push(`${def.key}: unit must be ${def.unit}; convert the value first`);
        continue;
      }
      if (!Number.isFinite(input.value) || input.value < def.min || input.value > def.max) {
        problems.push(`${def.key}: value must be between ${def.min} and ${def.max} ${def.unit}`);
        continue;
      }
      markers[def.key] = { value: roundValue(input.value), unit: def.unit };
    }
    return problems.length > 0 ? { ok: false, problems } : { ok: true, markers };
  }
}

/** The one catalogue the app uses. */
export const MARKER_CATALOGUE = new MarkerCatalogue();

export interface MarkerPoint {
  date: string;
  value: number;
}

export interface MarkerTrend {
  key: BiomarkerKey;
  label: string;
  group: BiomarkerGroup;
  unit: string;
  latest: MarkerPoint;
  /** The reading before the latest, or null with only one. */
  previous: MarkerPoint | null;
  /** latest − previous, rounded to 3 decimals; null with only one reading. */
  change: number | null;
  points: MarkerPoint[];
}

export interface RatioValue {
  value: number;
  date: string;
}

export interface LabSummary {
  reportCount: number;
  firstDate: string | null;
  lastDate: string | null;
  /** One row per marker that has any reading, in catalogue order. */
  markers: MarkerTrend[];
  /** From the latest report that has both values; never stored. */
  ratios: { tcHdl: RatioValue | null; tgHdl: RatioValue | null };
}

/** Builds trends and on-the-fly ratios from a member's reports. */
export class LabSummaryBuilder {
  constructor(private readonly catalogue: MarkerCatalogue = MARKER_CATALOGUE) {}

  /** `only` limits the markers (all when empty or missing). Reports may come in any order. */
  build(reports: readonly LabReport[], only: readonly BiomarkerKey[] = []): LabSummary {
    const sorted = [...reports].sort((a, b) => a.date.localeCompare(b.date));
    const wanted = new Set(only);
    const markers: MarkerTrend[] = [];
    for (const def of this.catalogue.all()) {
      if (wanted.size > 0 && !wanted.has(def.key)) continue;
      const points = sorted.flatMap((r) => {
        const reading = r.markers[def.key];
        return reading ? [{ date: r.date, value: reading.value }] : [];
      });
      const latest = points.at(-1);
      if (!latest) continue;
      const previous = points.at(-2) ?? null;
      markers.push({
        key: def.key,
        label: def.label,
        group: def.group,
        unit: def.unit,
        latest,
        previous,
        change: previous ? roundValue(latest.value - previous.value) : null,
        points,
      });
    }
    return {
      reportCount: sorted.length,
      firstDate: sorted[0]?.date ?? null,
      lastDate: sorted.at(-1)?.date ?? null,
      markers,
      ratios: {
        tcHdl: this.ratio(sorted, "total_cholesterol", "hdl"),
        tgHdl: this.ratio(sorted, "triglycerides", "hdl"),
      },
    };
  }

  /** top ÷ bottom from the newest report holding both, 2 decimals. */
  private ratio(sortedReports: readonly LabReport[], top: BiomarkerKey, bottom: BiomarkerKey): RatioValue | null {
    for (let i = sortedReports.length - 1; i >= 0; i--) {
      const report = sortedReports[i]!;
      const a = report.markers[top];
      const b = report.markers[bottom];
      if (a && b && b.value > 0) return { value: Math.round((a.value / b.value) * 100) / 100, date: report.date };
    }
    return null;
  }
}
