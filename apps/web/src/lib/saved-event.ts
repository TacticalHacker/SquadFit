/**
 * Feature 023: a tiny in-page signal that the member just saved on the Workouts screen, so the squad strip can show
 * "+x kg" on the raid bar. The strip's data itself arrives with the page refresh that follows every save.
 */
const EVENT = "sf:saved";

export function emitSaved(detail: { raidKg: number }) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail }));
}

export function onSaved(fn: (detail: { raidKg: number }) => void): () => void {
  const handler = (e: Event) => fn((e as CustomEvent<{ raidKg: number }>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
