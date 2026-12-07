"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarCheck, Check } from "lucide-react";
import { addDays, type ProgramCardResponse } from "@calci/shared";
import {
  PROGRAM_COPY,
  finaleLine,
  goalLabel,
  joinUntilLine,
  joinedStartsLine,
  programLengthLine,
  programStartLine,
  progressLine,
  settleLine,
  squadLine,
  todayOpenLine,
  welcomeBackLine,
} from "@/lib/plain";
import { Avatar } from "./avatar";
import { ProgramJoinSheet } from "./program-join-sheet";
import { badgeClass, buttonClass, cardClass, linkClass, secondaryButtonClass } from "./form-bits";

const MAX_AVATARS = 6;

/**
 * Feature 027: the program card on /squad (FR-004, FR-012, FR-015). Upcoming → "Join"; joined → your progress and what
 * today still needs; the squad row shows who's in (never ranked, join order, hidden members only in the counts).
 */
export function ProgramCard({ data, today }: { data: ProgramCardResponse; today: string }) {
  const { program, squad, you } = data;
  const [sheet, setSheet] = useState<"join" | "goal" | null>(null);
  if (!program || !you) return null;
  const href = `/squad/programs/${program.programId}`;
  const joined = you.joined;

  let status: React.ReactNode = null;
  if (program.status === "upcoming") {
    status = joined ? (
      <p className="text-sm font-medium text-ink">{joinedStartsLine(program.startDate, today)}</p>
    ) : (
      <p className="text-sm text-ink-2">{joinUntilLine(program.joinUntil)}</p>
    );
  } else if (program.status === "live" && joined) {
    const t = you.today;
    status = (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium tabular-nums text-ink">{progressLine(program.day, program.lengthDays, you.countedDays, you.target)}</p>
        {t ? (
          <p className={`flex items-center gap-1.5 text-sm ${t.counts ? "text-success" : "text-ink-2"}`}>
            {t.counts ? <Check aria-hidden size={16} strokeWidth={1.75} /> : null}
            {t.counts ? (t.afterGap ? welcomeBackLine(t.day) : `Day ${t.day} counts`) : todayOpenLine(t.open, t.mealsNeeded)}
          </p>
        ) : null}
      </div>
    );
  } else if (program.status === "settling") {
    status = (
      <p className="text-sm text-ink-2">
        {joined ? `${progressLine(null, program.lengthDays, you.countedDays, you.target)} · ` : ""}
        {settleLine(addDays(program.endDate, 2))}
      </p>
    );
  } else if (program.status === "ended" && joined) {
    status = <p className="text-sm text-ink-2">{finaleLine(you.countedDays, you.clearedAt !== null)}</p>;
  }

  const canJoinNow = !joined && you.canJoin;
  const blocked = !joined && !you.canJoin ? (you.joinBlockedBy === "in_other_program" ? PROGRAM_COPY.inOther : PROGRAM_COPY.closed) : null;

  return (
    <section id="program" aria-labelledby="program-heading" className={`${cardClass} flex scroll-mt-20 flex-col gap-3 p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="program-heading" className="flex items-center gap-2 text-lg font-semibold">
            <CalendarCheck aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
            <span className="truncate">{program.status === "upcoming" && !joined ? programStartLine(program.name, program.startDate) : program.name}</span>
          </h2>
          {program.status === "upcoming" && !joined && program.pitch ? <p className="text-sm text-ink-2">{program.pitch}</p> : null}
        </div>
        {program.status === "upcoming" ? <span className={badgeClass}>Upcoming</span> : null}
      </div>

      {status}
      {joined && you.goal ? <p className="text-xs text-muted">{`${PROGRAM_COPY.goalTitle}: ${goalLabel(you.goal)} · only you see this`}</p> : null}

      {squad ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted tabular-nums">
            {program.status === "upcoming" ? programLengthLine(program.lengthDays, squad.joined) : squadLine(program.day, program.lengthDays, squad.joined, squad.showedUpToday)}
          </p>
          {squad.members.length > 0 ? (
            <ul aria-label={PROGRAM_COPY.whoIsIn} className="flex items-center gap-1.5">
              {squad.members.slice(0, MAX_AVATARS).map((r) => (
                <li key={r.member.userId} className="relative" title={r.member.displayName}>
                  <Link href={`/squad/${r.member.userId}`} aria-label={`${r.member.displayName}${r.todayCounted ? ", today counts" : ""}`} className="block rounded-full">
                    <span className={`block rounded-full ${r.todayCounted ? "ring-2 ring-accent-fill ring-offset-1 ring-offset-surface" : ""}`}>
                      <Avatar displayName={r.member.displayName} avatarUrl={r.member.avatarUrl} userId={r.member.userId} size={32} />
                    </span>
                  </Link>
                </li>
              ))}
              {squad.members.length > MAX_AVATARS ? (
                <li>
                  <Link href={href} className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-surface-2 px-2 text-xs font-medium text-ink-2">
                    +{squad.members.length - MAX_AVATARS}
                  </Link>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {blocked && (program.status === "upcoming" || program.status === "live") ? <p className="text-sm text-muted">{blocked}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={href} className={`${linkClass} inline-flex min-h-11 items-center text-sm`}>
          {PROGRAM_COPY.viewProgram}
        </Link>
        {canJoinNow ? (
          <button type="button" onClick={() => setSheet("join")} className={buttonClass}>
            {PROGRAM_COPY.join}
          </button>
        ) : joined && (program.status === "upcoming" || program.status === "live") ? (
          <button type="button" onClick={() => setSheet("goal")} className={`${secondaryButtonClass} text-sm`}>
            {PROGRAM_COPY.changeGoal}
          </button>
        ) : null}
      </div>

      {sheet ? <ProgramJoinSheet program={program} you={you} mode={sheet} onClose={() => setSheet(null)} /> : null}
    </section>
  );
}

