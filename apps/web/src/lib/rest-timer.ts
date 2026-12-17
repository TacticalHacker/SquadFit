/**
 * Feature 036: how long the rest timer runs after a set is logged. Kept on this phone only (no server field, no
 * effect on anything others see); 0 turns it off.
 */
export const REST_CHOICES = [0, 60, 90, 120, 180] as const;
export type RestSeconds = (typeof REST_CHOICES)[number];
export const DEFAULT_REST: RestSeconds = 90;
const KEY = "sf:rest:v1";

export function loadRest(storage: Pick<Storage, "getItem"> | null): RestSeconds {
  try {
    const raw = storage?.getItem(KEY);
    const n = raw == null || raw === "" ? NaN : Number(raw);
    return (REST_CHOICES as readonly number[]).includes(n) ? (n as RestSeconds) : DEFAULT_REST;
  } catch {
    return DEFAULT_REST;
  }
}

export function saveRest(storage: Pick<Storage, "setItem"> | null, seconds: RestSeconds): void {
  try {
    storage?.setItem(KEY, String(seconds));
  } catch {
    // Private mode or full storage: the choice lasts for this visit only.
  }
}

/** Whole seconds left until `endsAt` (never below 0). */
export const restLeft = (endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - now) / 1000));
