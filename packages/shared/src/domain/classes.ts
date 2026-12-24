import { z } from "zod";
import { caloriesFor } from "./calories";
import { EDIT_WINDOW_DAYS, addDays } from "./day";

/*
 * Feature 041: class workouts (aerobics, Zumba, power yoga, CrossFit, other) with intensity, body focus,
 * intensity minutes and a spoken-sentence parser. Pure; see specs/041-class-workouts/spec.md.
 */

export const CLASS_TYPES = ["aerobics", "zumba", "power_yoga", "crossfit", "other"] as const;
export type ClassType = (typeof CLASS_TYPES)[number];
export const ClassTypeSchema = z.enum(CLASS_TYPES, { error: "Choose a class type" });

export const INTENSITIES = ["easy", "moderate", "hard"] as const;
export type Intensity = (typeof INTENSITIES)[number];
export const IntensitySchema = z.enum(INTENSITIES, { error: "Choose Easy, Moderate or Hard" });

export const FOCUS_AREAS = ["upper", "lower", "core", "full"] as const;
export type Focus = (typeof FOCUS_AREAS)[number];
export const FocusSchema = z
  .array(z.enum(FOCUS_AREAS, { error: "Choose Upper, Lower, Core or Full body" }))
  .max(FOCUS_AREAS.length)
  .transform((f) => sortFocus(f));

/** Default minutes for a class added from a chip. */
export const CLASS_DEFAULT_MINUTES = 45;
/** Weekly intensity-minutes goal: WHO 150 moderate (or 75 vigorous, which count double). */
export const INTENSITY_WEEK_GOAL = 150;

/**
 * MET values from the 2024 Adult Compendium of Physical Activities (conditioning exercise). CrossFit uses the
 * moderate HIIT (02210), vigorous circuit (02040) and vigorous HIIT (02214) codes; "other" is a generic range.
 */
export const CLASS_MET: Record<ClassType, Record<Intensity, number>> = {
  aerobics: { easy: 4.8, moderate: 7.3, hard: 8.0 },
  zumba: { easy: 5.5, moderate: 6.5, hard: 8.0 },
  power_yoga: { easy: 2.7, moderate: 4.0, hard: 8.0 },
  crossfit: { easy: 7.0, moderate: 7.5, hard: 11.0 },
  other: { easy: 3.5, moderate: 5.0, hard: 8.0 },
};

/** The entry's rate snapshot for a class: kcal per 60 minutes = MET × body kg (1 MET ≈ 1 kcal/kg/h). */
export function classRate(classType: ClassType, intensity: Intensity, bodyKg: number): { rateMinutes: number; rateCalories: number } {
  return { rateMinutes: 60, rateCalories: Math.max(1, Math.round(CLASS_MET[classType][intensity] * bodyKg)) };
}

/** Calories for a class, through the same rate math as every activity entry (`caloriesFor`). */
export function classCalories(classType: ClassType, intensity: Intensity, bodyKg: number, minutes: number): number {
  const r = classRate(classType, intensity, bodyKg);
  return caloriesFor(r.rateMinutes, r.rateCalories, minutes);
}

/** Moderate minutes count once, hard minutes twice; easy and unrated entries add nothing. */
export function intensityMinutes(entries: readonly { minutes: number; intensity?: Intensity | null }[]): number {
  let total = 0;
  for (const e of entries) {
    if (e.intensity === "moderate") total += e.minutes;
    else if (e.intensity === "hard") total += 2 * e.minutes;
  }
  return total;
}

export function sortFocus(focus: readonly Focus[]): Focus[] {
  return FOCUS_AREAS.filter((f) => focus.includes(f));
}

// ---- spoken sentence parser ----

export interface ParseActivity {
  workoutId: string;
  name: string;
  classType: ClassType | null;
}

export type ParsedMatch =
  | { kind: "activity"; workoutId: string; name: string }
  | { kind: "class"; classType: ClassType }
  | null;

export interface ParsedClassLog {
  match: ParsedMatch;
  minutes: number | null;
  intensity: Intensity | null;
  focus: Focus[];
  /** The day to log on: today, or a named day inside the edit window. */
  date: string;
  /** A day was named but it is outside the edit window; `date` stays today. */
  dayLocked: boolean;
}

const CLASS_WORDS: [RegExp, ClassType][] = [
  [/\b(z[ou]{1,2}mba|sumba)\b/, "zumba"],
  [/\b(step aerobics|aerobics?|step class)\b/, "aerobics"],
  [/\b(power yoga|vinyasa|yoga)\b/, "power_yoga"],
  [/\b(cross ?fit|wod)\b/, "crossfit"],
];

const INTENSITY_WORDS: [RegExp, Intensity][] = [
  [/\b(high intensity|hard|intense|tough|vigorous|brutal|heavy)\b/, "hard"],
  [/\b(low intensity|easy|light|gentle|relaxed|chill)\b/, "easy"],
  [/\b(moderate|medium|normal|steady)\b/, "moderate"],
];

const FOCUS_WORDS: [RegExp, Focus][] = [
  [/\b(upper( body)?|arms?|chest|shoulders?)\b/, "upper"],
  [/\b(lower( body)?|legs?|glutes?|thighs?|booty)\b/, "lower"],
  [/\b(core|abs|abdominals?|stomach)\b/, "core"],
  [/\b(full( body)?|whole body|total body|everything)\b/, "full"],
];

const UNITS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "forty five" → "45", "twenty" → "20". */
function wordsToDigits(text: string): string {
  return text
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/g, (_, t: string, u: string) => String(TENS[t]! + UNITS[u]!))
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (t: string) => String(TENS[t]!))
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g, (u: string) => String(UNITS[u]!));
}

function parseMinutes(text: string): number | null {
  const t = text;
  let m: RegExpMatchArray | null;
  if (/\b(an?|1) (hour|hr) and a half\b/.test(t) || /\b1 and a half hours?\b/.test(t)) return 90;
  if (/\bhalf (an )?hour\b/.test(t)) return 30;
  if ((m = t.match(/\b(\d+(?:\.\d+)?) ?(?:hours?|hrs?|h)\b(?: and (\d+) ?(?:minutes?|mins?))?/))) {
    return Math.round(Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0));
  }
  if (/\ban? (hour|hr)\b/.test(t)) return 60;
  if ((m = t.match(/\b(\d+) ?(?:minutes?|mins?|m)\b/))) return Number(m[1]);
  // A bare number ("zumba 45") is read as minutes when it is plausible.
  if ((m = t.match(/\b(\d+)\b/)) && Number(m[1]) >= 5 && Number(m[1]) <= 300) return Number(m[1]);
  return null;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function parseDay(text: string, today: string): { date: string; dayLocked: boolean } {
  let back: number | null = null;
  if (/\bday before yesterday\b/.test(text)) back = 2;
  else if (/\byesterday\b/.test(text)) back = 1;
  else {
    const named = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(text));
    if (named >= 0) {
      const todayDow = new Date(`${today}T00:00:00Z`).getUTCDay();
      back = (todayDow - named + 7) % 7;
    }
  }
  if (back === null) return { date: today, dayLocked: false };
  if (back > EDIT_WINDOW_DAYS) return { date: today, dayLocked: true };
  return { date: addDays(today, -back), dayLocked: false };
}

function parseMatch(text: string, own: readonly ParseActivity[]): ParsedMatch {
  // The member's own names first, longest first, so "Power Yoga Flow" wins over "Yoga".
  const byName = [...own].sort((a, b) => b.name.length - a.name.length);
  for (const a of byName) {
    const n = a.name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (n && new RegExp(`\\b${n.replace(/ /g, "\\s+")}\\b`).test(text)) return { kind: "activity", workoutId: a.workoutId, name: a.name };
  }
  for (const [re, classType] of CLASS_WORDS) {
    if (!re.test(text)) continue;
    const owned = own.find((a) => a.classType === classType);
    return owned ? { kind: "activity", workoutId: owned.workoutId, name: owned.name } : { kind: "class", classType };
  }
  return null;
}

/** Reads a sentence such as "45 minutes of Zumba, hard, mostly legs". Nothing is saved from this alone. */
export function parseClassUtterance(raw: string, own: readonly ParseActivity[], today: string): ParsedClassLog {
  const text = wordsToDigits(raw.toLowerCase().replace(/[^a-z0-9.\s]/g, " ").replace(/\s+/g, " ").trim());
  const intensity = INTENSITY_WORDS.find(([re]) => re.test(text))?.[1] ?? null;
  const focus = sortFocus(FOCUS_WORDS.filter(([re]) => re.test(text)).map(([, f]) => f));
  return { match: parseMatch(text, own), minutes: parseMinutes(text), intensity, focus, ...parseDay(text, today) };
}
