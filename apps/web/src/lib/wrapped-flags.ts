"use client";

import { useSyncExternalStore } from "react";

/**
 * Feature 038: what Wrapped remembers on this phone, per member, and never sends to the server: whether it was opened
 * (the /squad card folds to a replay row and the Workouts strip line goes), whether it has already opened by itself,
 * and roasts on or off.
 */
const seenKey = (username: string) => `sf:wrapped:seen:v1:${username}`;
const roastKey = (username: string) => `sf:wrapped:roast:v1:${username}`;
const autoKey = (username: string) => `sf:wrapped:auto:v1:${username}`;
const CHANGE = "sf:wrapped-change";

export type RoastChoice = "on" | "off";

/** Only used when storage is blocked, so a tap still works for this visit. */
const memory = new Map<string, string>();

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGE));
}

const asChoice = (value: string | null): RoastChoice | null => (value === "on" || value === "off" ? value : null);

/** `serverSnapshot` is what the server renders before the phone is read (it differs per screen, see each use). */
export function useWrappedSeen(username: string, serverSnapshot: boolean): boolean {
  return useSyncExternalStore(
    subscribe,
    () => read(seenKey(username)) !== null,
    () => serverSnapshot,
  );
}

export function markWrappedSeen(username: string) {
  if (read(seenKey(username)) === null) write(seenKey(username), "1");
}

/**
 * True once per phone, for opening Wrapped by itself; never for a member who already opened it. The mark is saved
 * before the caller moves, so a story that fails to load can't send them away from the logger again. With storage
 * blocked it is always false: "once" can't be kept there.
 */
export function claimAutoOpen(username: string): boolean {
  try {
    const store = window.localStorage;
    if (store.getItem(seenKey(username)) !== null || store.getItem(autoKey(username)) !== null) return false;
    store.setItem(autoKey(username), "1");
    return true;
  } catch {
    return false;
  }
}

export function useRoastChoice(username: string): RoastChoice | null {
  return useSyncExternalStore(
    subscribe,
    () => asChoice(read(roastKey(username))),
    () => null,
  );
}

export const setRoastChoice = (username: string, choice: RoastChoice) => write(roastKey(username), choice);
