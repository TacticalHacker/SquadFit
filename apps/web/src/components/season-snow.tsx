"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Snowflake } from "lucide-react";

const PLAY_MS = 4200;

/**
 * A fixed list, so rendering stays deterministic:
 * [left %, size px (0 = snowflake glyph), delay s, duration s, opacity, sideways drift px, resting height %]
 */
const FLAKES: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [3, 4, 0.1, 2.9, 0.8, 10, 18],
  [8, 0, 0.8, 3.0, 0.7, -12, 52],
  [13, 3, 0.4, 2.5, 0.6, 14, 34],
  [18, 6, 1.1, 2.7, 0.9, -8, 8],
  [23, 4, 0.0, 3.2, 0.5, 16, 66],
  [28, 3, 0.7, 2.6, 0.8, -14, 24],
  [33, 0, 0.2, 2.8, 0.9, 12, 12],
  [38, 5, 0.9, 3.1, 0.6, -16, 44],
  [43, 3, 0.5, 2.4, 0.7, 8, 74],
  [48, 6, 0.3, 3.0, 0.8, -10, 28],
  [53, 4, 1.2, 2.5, 0.5, 15, 58],
  [58, 3, 0.1, 2.7, 0.9, -6, 6],
  [63, 0, 1.0, 2.9, 0.8, 10, 38],
  [68, 5, 0.6, 2.6, 0.7, -15, 70],
  [73, 4, 0.0, 2.8, 0.9, 12, 16],
  [78, 3, 0.8, 3.2, 0.6, -12, 48],
  [83, 6, 0.4, 2.4, 0.8, 6, 30],
  [87, 0, 0.5, 3.1, 0.7, -9, 62],
  [92, 4, 1.1, 2.7, 0.6, -16, 10],
  [96, 3, 0.2, 3.0, 0.8, -7, 40],
];

/**
 * Feature 032: a few seconds of gold snowfall on every full page load. The app layout stays mounted during in-app
 * navigation, so switching tabs doesn't replay it. Never blocks a tap.
 */
export function SeasonSnow() {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    // Started from a timer, so React's double-run of effects in dev still plays it once.
    const start = setTimeout(() => setPlaying(true), 0);
    const stop = setTimeout(() => setPlaying(false), PLAY_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, []);

  if (!playing) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[45vh] overflow-hidden">
      {FLAKES.map(([left, size, delay, duration, opacity, drift, rest]) => {
        const style = {
          left: `${left}%`,
          animation: `sf-snow ${duration}s linear ${delay}s both`,
          "--flake-o": opacity,
          "--flake-dx": `${drift}px`,
          "--flake-y": `${rest}%`,
        } as CSSProperties;
        return size === 0 ? (
          <Snowflake key={left} size={12} strokeWidth={1.75} className="snow-still absolute top-0 text-accent" style={style} />
        ) : (
          <span key={left} className="snow-still absolute top-0 rounded-full bg-accent" style={{ ...style, width: size, height: size }} />
        );
      })}
    </div>
  );
}
