import { z } from "zod";

/**
 * Feature 029: what a set's kg means. Members type the number written on the equipment; these functions do the
 * multiplying and decide which sets may be compared. Pure; see specs/029-equipment-weight-entry.
 */

export const EQUIPMENT = ["dumbbell", "barbell", "cable", "machine", "bodyweight"] as const;
export const EquipmentSchema = z.enum(EQUIPMENT);
export type Equipment = z.infer<typeof EquipmentSchema>;

/** "unknown" = the member skipped the past-log question. An absent value = an old log nobody has classified yet. */
export const SetEquipmentSchema = z.enum([...EQUIPMENT, "unknown"]);
export type SetEquipment = z.infer<typeof SetEquipmentSchema>;

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  dumbbell: "Dumbbell",
  barbell: "Barbell",
  cable: "Cable",
  machine: "Machine",
  bodyweight: "Bodyweight",
};

export interface SetVariant {
  equipment?: SetEquipment | null;
  oneArm?: boolean;
}

export const supportsOneArm = (e: SetEquipment | null | undefined) => e === "dumbbell" || e === "cable";
export const isOneArm = (s: SetVariant) => s.oneArm === true && supportsOneArm(s.equipment);

/** The variant of a set or PR, with absent fields left out (strict response schemas). */
export const variantFields = (s: SetVariant): { equipment?: SetEquipment; oneArm?: boolean } => ({
  ...(s.equipment ? { equipment: s.equipment } : {}),
  ...(s.oneArm ? { oneArm: true } : {}),
});

/** FR-009: dumbbells count both (or both arms), one-arm cable counts both arms, everything else as typed. */
export const volumeFactor = (s: SetVariant) => (s.equipment === "dumbbell" || (s.equipment === "cable" && s.oneArm === true) ? 2 : 1);

/** One set's volume in tenths of a kg (integer, so sums never drift). The only volume rule in the product. */
export const setVolumeTenths = (s: SetVariant & { reps: number; weightKg: number }) => s.reps * Math.round(s.weightKg * 10) * volumeFactor(s);

/** The comparison group of a set (FR-011), or null for sets that are never compared. */
export function variantOf(s: SetVariant): string | null {
  if (!s.equipment || s.equipment === "unknown") return null;
  return isOneArm(s) ? `${s.equipment}@1` : s.equipment;
}

export const liftKey = (exerciseId: string, variant: string) => `${exerciseId}@${variant}`;

/** FR-003 weight stepper. */
export const equipmentStep = (e: SetEquipment | null | undefined) => (e === "cable" || e === "machine" ? 5 : 2.5);

// ---------------------------------------------------------------- library metadata

export interface ExerciseEquipment {
  options: readonly Equipment[];
  /** Preselected for a member with no history (always one of `options`). */
  default: Equipment;
  /** Old logs are ambiguous (dumbbell or something else), so the member is asked once. */
  ask: boolean;
}

export interface Preset {
  equipment?: Equipment;
  oneArm?: boolean;
}

/** An old name of a library exercise, with what that name implied. */
export interface Alias extends Preset {
  name: string;
}

/** What a typed name says about the equipment, or null. */
export function inferEquipment(name: string): Equipment | null {
  const n = name.toLowerCase();
  if (/dumb\s?bell|\bdb\b/.test(n)) return "dumbbell";
  if (/barbell|ez[\s-]?bar/.test(n)) return "barbell";
  if (/cable|pull\s?down|push\s?down/.test(n)) return "cable";
  if (/machine|smith/.test(n)) return "machine";
  if (/pull[\s-]?up|push[\s-]?up|chin[\s-]?up|\bdips?\b|plank|crunch|sit[\s-]?up/.test(n)) return "bodyweight";
  return null;
}

/** Admin-added and members' own exercises offer every chip; old logs are asked about only when the name says nothing. */
export function openEquipment(name: string, chosen?: Equipment): ExerciseEquipment {
  const inferred = inferEquipment(name);
  return { options: EQUIPMENT, default: chosen ?? inferred ?? "machine", ask: inferred === null };
}

// ---------------------------------------------------------------- duplicate names (merging)

const ONE_ARM_WORDS = /\b(single|one)[\s-]*(arm(ed)?|hand(ed)?)\b|\bunilateral\b/i;
const EQUIPMENT_WORDS: readonly [RegExp, Equipment][] = [
  [/\bdumb[\s-]?bells?\b|\bdb\b/i, "dumbbell"],
  [/\bbarbell\b|\bez[\s-]?bar\b/i, "barbell"],
  [/\bcable\b/i, "cable"],
  [/\bmachine\b/i, "machine"],
];

/** "Single arm …", "One-hand …": the name itself says the movement is one arm at a time. */
export const isOneArmName = (name: string) => ONE_ARM_WORDS.test(name);

const key = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export interface DuplicateTarget {
  id: string;
  name: string;
  kind: "strength" | "cardio";
  equipment?: ExerciseEquipment;
  aliases?: readonly Alias[];
}

export interface DuplicateMatch extends Preset {
  exerciseId: string;
}

/**
 * FR-017: the library exercise `name` duplicates, with the equipment and arm setting the name implies, or null.
 * Deliberately exact: a name or alias, else the same after removing one arm word and one equipment word, and only when
 * that exercise offers the equipment. A typo or a different movement never matches.
 */
export function matchDuplicate(name: string, library: readonly DuplicateTarget[]): DuplicateMatch | null {
  const find = (n: string) => {
    const k = key(n);
    for (const e of library) {
      if (e.kind !== "strength") continue;
      if (key(e.name) === k) return { exercise: e, alias: undefined as Alias | undefined };
      const alias = e.aliases?.find((a) => key(a.name) === k);
      if (alias) return { exercise: e, alias };
    }
    return null;
  };
  const exact = find(name);
  if (exact) return { exerciseId: exact.exercise.id, ...presetOf(exact.alias) };

  const oneArm = ONE_ARM_WORDS.test(name);
  let rest = name.replace(ONE_ARM_WORDS, " ");
  const word = EQUIPMENT_WORDS.find(([re]) => re.test(rest));
  if (word) rest = rest.replace(word[0], " ");
  if (!oneArm && !word) return null;
  const hit = find(rest);
  if (!hit?.exercise.equipment) return null;
  const { options, default: fallback } = hit.exercise.equipment;
  let equipment = word?.[1] ?? hit.alias?.equipment;
  if (equipment && !options.includes(equipment)) return null;
  if (oneArm && !supportsOneArm(equipment)) {
    if (equipment) return null;
    equipment = supportsOneArm(fallback) ? fallback : options.find(supportsOneArm);
    if (!equipment) return null;
  }
  return { exerciseId: hit.exercise.id, ...(equipment ? { equipment } : {}), ...(oneArm ? { oneArm: true } : {}) };
}

export const presetOf = (p: Preset | undefined): Preset => ({
  ...(p?.equipment ? { equipment: p.equipment } : {}),
  ...(p?.oneArm ? { oneArm: true } : {}),
});

// ---------------------------------------------------------------- the past-log question (FR-020)

export const PAST_ANSWERS = ["perDumbbell", "bothDumbbells", "other", "skip"] as const;
export const PastAnswerSchema = z.enum(PAST_ANSWERS);
export type PastAnswer = z.infer<typeof PastAnswerSchema>;

/**
 * Classify a day's unclassified sets by the member's answer; null when there are none. Only equipment (and, for "both
 * dumbbells together", the weight, halved to the nearest 0.5 kg) changes: ticks and times are kept.
 */
export function applyPastAnswer<S extends SetVariant & { weightKg: number }>(
  sets: readonly S[],
  answer: PastAnswer,
  options: readonly Equipment[],
): S[] | null {
  if (!sets.some((s) => !s.equipment)) return null;
  const other = (["barbell", "machine", "cable", "bodyweight"] as const).find((e) => options.includes(e)) ?? "machine";
  const equipment: SetEquipment = answer === "skip" ? "unknown" : answer === "other" ? other : "dumbbell";
  return sets.map((s) =>
    s.equipment ? s : { ...s, equipment, ...(answer === "bothDumbbells" ? { weightKg: Math.round(s.weightKg) / 2 } : {}) },
  );
}

// ---------------------------------------------------------------- wording

const nf = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

/** "15 kg ×2", "30 kg bar", "30 kg stack", "BW +10 kg", "12.5 kg" (one arm, or unclassified). */
export function formatSetWeight(s: SetVariant & { weightKg: number }): string {
  const w = `${nf.format(s.weightKg)} kg`;
  if (s.equipment === "bodyweight") return s.weightKg === 0 ? "BW" : `BW +${w}`;
  if (s.weightKg === 0 && !s.equipment) return "BW";
  if (isOneArm(s)) return w;
  if (s.equipment === "dumbbell") return `${w} ×2`;
  if (s.equipment === "barbell") return `${w} bar`;
  if (s.equipment === "cable") return `${w} stack`;
  if (s.equipment === "machine") return `${w} machine`;
  return w;
}

/** "15 kg ×2 · 10", "12.5 kg · 10/arm". */
export const formatSetShort = (s: SetVariant & { weightKg: number; reps: number }) =>
  `${formatSetWeight(s)} · ${s.reps}${isOneArm(s) ? "/arm" : ""}`;

/** "dumbbell", "cable, one arm"; empty for unclassified. */
export function variantLabel(s: SetVariant): string {
  if (!s.equipment || s.equipment === "unknown") return "";
  return `${EQUIPMENT_LABELS[s.equipment].toLowerCase()}${isOneArm(s) ? ", one arm" : ""}`;
}

/** "Bicep Curl (dumbbell)"; the plain name when the equipment is unknown. */
export const withVariant = (name: string, s: SetVariant) => {
  const label = variantLabel(s);
  return label ? `${name} (${label})` : name;
};
