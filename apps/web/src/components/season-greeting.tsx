"use client";

import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { browserStorage } from "@/lib/gym-draft";
import { SEASON_COPY } from "@/lib/plain";

/** Feature 032: hidden once per device and day. Guarded: blocked storage just means the line can show again. */
const CHANGE_EVENT = "sf:season-change";
const storageKey = (username: string, date: string) => `sf:season:v1:${username}:${date}`;

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isHidden(key: string): boolean {
  try {
    return browserStorage()?.getItem(key) === "1";
  } catch {
    return false;
  }
}

function hide(key: string): void {
  try {
    browserStorage()?.setItem(key, "1");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // quota or private mode: best effort
  }
}

/** The seasonal greeting under the day nav on Workouts (today only). */
export function SeasonGreeting({ username, date, text }: { username: string; date: string; text: string }) {
  const key = storageKey(username, date);
  // The server can't know whether this device hid it, so it renders nothing.
  const hidden = useSyncExternalStore(
    subscribe,
    () => isHidden(key),
    () => true,
  );
  if (hidden) return null;

  return (
    <div className="fade-in flex items-start gap-2">
      <p className="line-clamp-2 min-w-0 flex-1 text-sm text-ink-2">{text}</p>
      <button
        type="button"
        aria-label={SEASON_COPY.hide}
        onClick={() => hide(key)}
        className="-my-3 -mr-3 grid min-h-11 min-w-11 place-items-center rounded-md text-muted transition-colors duration-150 hover:text-ink active:bg-press active:duration-0"
      >
        <X aria-hidden size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}
