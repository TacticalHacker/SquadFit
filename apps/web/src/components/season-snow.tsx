"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { Snowflake } from "lucide-react";
import { chromeButtonClass } from "@/components/form-bits";
import { browserStorage } from "@/lib/gym-draft";
import { SEASON_COPY } from "@/lib/plain";

/** Feature 032: snow is on until the member switches it off; the choice is kept on this device only. */
const STORAGE_KEY = "sf:snow:v1";
const CHANGE_EVENT = "sf:snow-change";
/** Used when storage is blocked, so the switch still works until the next page load. */
let fallback = true;

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readSnow(): boolean {
  try {
    const stored = browserStorage()?.getItem(STORAGE_KEY);
    return stored ? stored === "on" : fallback;
  } catch {
    return fallback;
  }
}

function writeSnow(on: boolean): void {
  fallback = on;
  try {
    browserStorage()?.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // quota or private mode: best effort
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** `null` on the server, which can't know what this device chose. */
function useSnow(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, readSnow, () => null);
}

/**
 * A fixed list, so rendering stays deterministic:
 * [left %, size px (0 = snowflake glyph), seconds to fall, start offset s, opacity, sway px, still position %]
 */
const FLAKES: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [3, 4, 13, 2, 0.45, 18, 18],
  [8, 0, 17, 11, 0.35, -22, 52],
  [13, 3, 11, 6, 0.3, 14, 84],
  [18, 5, 15, 13, 0.5, -16, 8],
  [23, 3, 18, 4, 0.3, 24, 66],
  [28, 4, 12, 9, 0.45, -14, 24],
  [33, 0, 16, 1, 0.45, 20, 92],
  [38, 3, 14, 12, 0.3, -24, 44],
  [43, 3, 10, 7, 0.4, 12, 74],
  [48, 5, 17, 15, 0.45, -18, 28],
  [53, 4, 13, 5, 0.3, 22, 58],
  [58, 3, 15, 10, 0.5, -12, 6],
  [63, 0, 18, 3, 0.4, 16, 38],
  [68, 4, 11, 8, 0.35, -20, 70],
  [73, 3, 16, 14, 0.5, 18, 16],
  [78, 5, 12, 0.5, 0.35, -22, 48],
  [83, 3, 14, 9.5, 0.45, 12, 88],
  [87, 0, 15, 6.5, 0.35, -16, 62],
  [92, 4, 10, 3.5, 0.35, -24, 10],
  [96, 3, 17, 12.5, 0.45, -12, 40],
];

/**
 * Gold snow falling behind the page for the whole season: cards and text sit on top of it, and it never
 * blocks a tap. With reduced motion the flakes stay still.
 */
export function SeasonSnow() {
  if (!useSnow()) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {FLAKES.map(([left, size, duration, offset, opacity, sway, still]) => {
        const style = {
          left: `${left}%`,
          opacity,
          // A negative delay starts each flake part-way down, so the screen is already snowing.
          animation: `sf-snow ${duration}s linear -${offset}s infinite`,
          "--flake-dx": `${sway}px`,
          "--flake-y": `${still}%`,
        } as CSSProperties;
        return size === 0 ? (
          <Snowflake key={left} size={12} strokeWidth={1.75} className="snow-flake absolute -top-4 text-accent" style={style} />
        ) : (
          <span key={left} className="snow-flake absolute -top-4 rounded-full bg-accent" style={{ ...style, width: size, height: size }} />
        );
      })}
    </div>
  );
}

/** Header switch for the snowfall. */
export function SnowToggle() {
  const on = useSnow() ?? true;
  return (
    <button
      type="button"
      aria-label={SEASON_COPY.snow}
      aria-pressed={on}
      title={SEASON_COPY.snow}
      onClick={() => writeSnow(!on)}
      className={chromeButtonClass}
    >
      <Snowflake aria-hidden size={20} strokeWidth={1.75} className={on ? "text-accent" : undefined} />
    </button>
  );
}
