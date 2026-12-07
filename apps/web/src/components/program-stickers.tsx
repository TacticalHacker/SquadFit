"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Award, Trophy } from "lucide-react";
import type { ProgramYou } from "@calci/shared";
import { prHaptic } from "@/lib/haptics";
import { STICKER_LABEL } from "@/lib/plain";

const CLEAR_KEY = (programId: string) => `sf:programclear:v1:${programId}`;
const noSubscribe = () => () => {};

/**
 * Feature 027 (FR-019): milestone stickers (7, 14 days, Cleared), kept forever. The first time a member sees their
 * Cleared sticker on this device it fades in once (no scale), with a best-effort haptic.
 */
export function ProgramStickers({ programId, you }: { programId: string; you: ProgramYou }) {
  const key = CLEAR_KEY(programId);
  const cleared = you.clearedAt !== null;
  const fresh = useSyncExternalStore(
    noSubscribe,
    () => {
      try {
        return cleared && localStorage.getItem(key) === null;
      } catch {
        return false;
      }
    },
    () => false,
  );
  useEffect(() => {
    if (!fresh) return;
    try {
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      // private mode: the moment may show again, which is harmless
    }
    prHaptic();
  }, [fresh, key]);

  const items = [
    { id: "d7", on: you.milestones.d7 !== null, label: STICKER_LABEL.d7 },
    { id: "d14", on: you.milestones.d14 !== null, label: STICKER_LABEL.d14 },
    { id: "cleared", on: cleared, label: STICKER_LABEL.cleared },
  ];
  if (!items.some((i) => i.on)) return null;
  return (
    <ul aria-label="Stickers" className="flex flex-wrap gap-2">
      {items
        .filter((i) => i.on)
        .map((i) => (
          <li
            key={i.id}
            className={`inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 py-1 text-sm font-medium text-accent ${
              i.id === "cleared" && fresh ? "stamp-in" : ""
            }`}
          >
            {i.id === "cleared" ? <Trophy aria-hidden size={16} strokeWidth={1.75} /> : <Award aria-hidden size={16} strokeWidth={1.75} />}
            {i.label}
          </li>
        ))}
    </ul>
  );
}
