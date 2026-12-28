"use client";

import Link from "next/link";
import type { RaidCard } from "@calci/shared";
import { SQUAD_PAGE_COPY, raidDaysLeft, raidTonnesLine, tonnesValue } from "@/lib/plain";
import { useMemberColors } from "./member-colors";

const OTHERS = "bg-raid-others-2";

/**
 * Feature 045 (Squad mockup, "Squad goal"): the live raid as one card near the top of /squad: its name, the squad's
 * total against the target, and one bar with a stretch per friend in their own colour (you in lime, everyone hidden
 * or gone as one grey "others" stretch, never named). The full raid card, with contributors and history, stays
 * further down; this links to it. It only draws what the raid card already shows (constitution VI 2.8.0).
 */
export function SquadGoal({ card }: { card: RaidCard }) {
  const colors = useMemberColors();
  const target = Math.max(1, card.targetKg);
  const width = (kg: number) => `${Math.min(100, (kg / target) * 100).toFixed(2)}%`;
  const segments = card.split?.segments ?? [];
  return (
    <Link
      href="#raid"
      aria-label={`${card.name}: ${raidTonnesLine(card.totalKg, card.targetKg)}. ${SQUAD_PAGE_COPY.goalLink}`}
      className="flex flex-col gap-2.5 rounded-card bg-surface px-4 py-3.5 transition-colors duration-150 active:bg-press active:duration-0"
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[0.9375rem] font-bold">{card.name}</span>
        <span className="flex shrink-0 items-baseline gap-1">
          <span className="num text-[1.75rem] leading-none font-extrabold">{tonnesValue(card.totalKg)}</span>
          <span className="text-[0.8125rem] text-muted">/ {tonnesValue(card.targetKg)} t</span>
        </span>
      </span>
      <span aria-hidden className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-line">
        {card.split ? (
          <>
            {segments.map((s) => (
              <span key={s.userId} className={`block h-full ${s.isYou ? "bg-accent-fill" : (colors.fillClass(s.userId) ?? OTHERS)}`} style={{ width: width(s.kg) }} />
            ))}
            {card.split.othersKg > 0 ? <span className={`block h-full ${OTHERS}`} style={{ width: width(card.split.othersKg) }} /> : null}
          </>
        ) : (
          <span className="block h-full bg-accent-fill" style={{ width: width(card.totalKg) }} />
        )}
      </span>
      <span className="text-xs text-muted">
        {card.split ? `${SQUAD_PAGE_COPY.goalNote} ` : ""}
        {card.daysLeft !== null ? raidDaysLeft(card.daysLeft) : ""}
      </span>
    </Link>
  );
}
