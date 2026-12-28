"use client";

import Link from "next/link";
import { Check, Flame } from "lucide-react";
import type { PulseMember } from "@calci/shared";
import { FASTING_COPY, SQUAD_TODAY_COPY, streakDays, trainedTodayLine } from "@/lib/plain";
import { Avatar } from "./avatar";
import { useMemberColors } from "./member-colors";

const AVATAR = 44;

/**
 * Top of /squad: who trained today (same data and order as the Workouts strip, `GET /squad/pulse`). A ring = trained
 * today; a breathing ring = training now (opt-in, feature 023). Each face opens that member's workouts for today.
 * Feature 045: the ring is the friend's own colour (lime without one) and the streak flame is ember.
 */
export function SquadToday({ members }: { members: readonly PulseMember[] }) {
  const colors = useMemberColors();
  if (members.length < 2) return null;
  const trained = members.filter((m) => m.trainedToday).length;
  // Longest streak first; ties (and no streak) keep the server's order (sort is stable).
  const ordered = [...members].sort((a, b) => b.streakDays - a.streakDays);
  return (
    <section aria-labelledby="today-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="today-heading" className="font-display text-2xl font-bold">
          {SQUAD_TODAY_COPY.heading}
        </h2>
        <Link href="/squad/today" className="inline-flex min-h-11 items-center text-sm text-muted tabular-nums hover:text-ink">
          {trainedTodayLine(trained, members.length)}
        </Link>
      </div>
      <ul aria-label="Squad members today" className="no-scrollbar fade-right -mx-1 flex gap-1 overflow-x-auto px-1">
        {ordered.map((m) => {
          const ring = m.trainedToday || m.trainingNow;
          return (
            <li key={m.userId} className="shrink-0">
              <Link
                href={`/squad/today#member-${m.userId}`}
                className="flex w-20 flex-col items-center gap-1 rounded-md py-1 transition-colors duration-150 active:bg-press active:duration-0"
              >
                <span className="relative grid size-14 place-items-center">
                  {ring ? (
                    <span aria-hidden className={`absolute inset-0 rounded-full border-[3px] ${colors.borderClass(m.userId) ?? "border-accent-fill"} ${m.trainingNow ? "training-ring" : ""}`} />
                  ) : null}
                  <span className={ring ? "" : "opacity-45 grayscale"}>
                    <Avatar displayName={m.displayName} avatarUrl={m.avatarUrl} userId={m.userId} size={AVATAR} />
                  </span>
                  {m.fastingToday ? (
                    <span className="absolute -left-1 top-0 inline-flex items-center gap-0.5 rounded-full border border-line bg-paper px-1 text-[10px] leading-4 font-medium text-ink-2">
                      <span aria-hidden>{FASTING_COPY.marker}</span>
                      <Check aria-hidden size={10} strokeWidth={2} />
                      <span className="sr-only">{FASTING_COPY.markerLabel}</span>
                    </span>
                  ) : null}
                  {m.streakDays > 0 ? (
                    <span className="absolute -right-1 bottom-0 inline-flex items-center gap-0.5 rounded-full border border-line bg-paper px-1 text-[11px] leading-4 font-semibold text-ink tabular-nums">
                      <Flame aria-hidden size={10} strokeWidth={2} className="text-ember" />
                      <span aria-hidden>{m.streakDays}</span>
                      <span className="sr-only">{streakDays(m.streakDays)}</span>
                    </span>
                  ) : null}
                </span>
                <span className={`w-full truncate text-center text-sm ${m.isYou ? "font-semibold" : "font-medium"} text-ink`}>
                  {m.isYou ? SQUAD_TODAY_COPY.you : m.displayName}
                </span>
                <span className={`text-xs ${m.trainingNow ? "font-semibold text-accent" : "text-muted"}`}>
                  {m.trainingNow ? SQUAD_TODAY_COPY.now : m.trainedToday ? SQUAD_TODAY_COPY.trained : SQUAD_TODAY_COPY.notYet}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
