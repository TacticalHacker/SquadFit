"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Feature 041: "Read back what I log" in the voice sheet, remembered per device (off by default). Storage may be unavailable. */
const KEY = "sf:voice-readback:v1";
const EVENT = "sf:voice-readback-change";
/** This tab's choice, so the toggle works even when storage is blocked. */
let memory: boolean | null = null;

function read(): boolean {
  if (memory !== null) return memory;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  const onStorage = () => {
    memory = null;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useVoiceReadBack(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((next: boolean) => {
    memory = next;
    try {
      window.localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // Blocked storage: `memory` keeps the choice until reload.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [on, set];
}

/** Says `text` with the browser's own voice; does nothing where speech synthesis is missing. */
export function speak(text: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    // Speech is a courtesy; a failure must never affect the save.
  }
}
