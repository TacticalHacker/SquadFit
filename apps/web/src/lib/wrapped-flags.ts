"use client";

import { useSyncExternalStore } from "react";

/**
 * Feature 038: the two Wrapped choices that stay on this phone, per member, and are never sent to the server: whether
 * Wrapped was opened (the /squad card folds to a replay row and the Workouts strip line goes) and roasts on or off.
 */
/** v2: Wrapped was live by mistake from 18 Dec, so a v1 "seen" must not hide the launch on 30 Dec. */
const seenKey = (username: string) => `sf:wrapped:seen:v2:${username}`;
/** v2 for the same reason: a v1 roast choice was made while Wrapped was live by mistake, before the launch. */
const roastKey = (username: string) => `sf:wrapped:roast:v2:${username}`;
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

export function useRoastChoice(username: string): RoastChoice | null {
  return useSyncExternalStore(
    subscribe,
    () => asChoice(read(roastKey(username))),
    () => null,
  );
}

export const setRoastChoice = (username: string, choice: RoastChoice) => write(roastKey(username), choice);
