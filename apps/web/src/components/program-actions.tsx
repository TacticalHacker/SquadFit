"use client";

import { useState, useTransition } from "react";
import type { ProgramInfo, ProgramYou } from "@calci/shared";
import { PROGRAM_COPY, goalLabel } from "@/lib/plain";
import { programAction } from "@/server/actions/programs";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { ProgramJoinSheet } from "./program-join-sheet";
import { buttonClass, dangerLinkClass, secondaryButtonClass } from "./form-bits";

/** Feature 027: Join / Change goal / Leave on the program page (FR-005–FR-008). The API decides what's allowed. */
export function ProgramActions({ program, you }: { program: ProgramInfo; you: ProgramYou }) {
  const [sheet, setSheet] = useState<"join" | "goal" | "leave" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = program.status === "upcoming" || program.status === "live";

  const leave = () =>
    start(async () => {
      setError(null);
      const r = await programAction({ action: "leave", programId: program.programId });
      if (r.ok) setSheet(null);
      else setError(r.error);
    });

  if (!you.joined) {
    if (!open) return null;
    if (!you.canJoin) return <p className="text-sm text-muted">{you.joinBlockedBy === "in_other_program" ? PROGRAM_COPY.inOther : PROGRAM_COPY.closed}</p>;
    return (
      <>
        <button type="button" onClick={() => setSheet("join")} className={`${buttonClass} self-start`}>
          {PROGRAM_COPY.join}
        </button>
        {sheet === "join" ? <ProgramJoinSheet program={program} you={you} mode="join" onClose={() => setSheet(null)} /> : null}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {you.goal ? <p className="text-sm text-ink-2">{`${PROGRAM_COPY.goalTitle}: ${goalLabel(you.goal)}`}</p> : null}
      <p className="text-xs text-muted">{PROGRAM_COPY.goalPrivate}</p>
      {open ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setSheet("goal")} className={`${secondaryButtonClass} text-sm`}>
            {PROGRAM_COPY.changeGoal}
          </button>
          <button type="button" onClick={() => setSheet("leave")} className={dangerLinkClass}>
            {PROGRAM_COPY.leave}
          </button>
        </div>
      ) : null}
      {sheet === "goal" ? <ProgramJoinSheet program={program} you={you} mode="goal" onClose={() => setSheet(null)} /> : null}
      {sheet === "leave" ? (
        <BottomSheet
          open
          onClose={() => setSheet(null)}
          label={PROGRAM_COPY.leaveTitle}
          header={
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{PROGRAM_COPY.leaveTitle}</h2>
              <SheetClose />
            </div>
          }
          footer={
            <div className="flex flex-col gap-2">
              {error ? (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              ) : null}
              <button type="button" disabled={pending} onClick={leave} className={secondaryButtonClass}>
                {PROGRAM_COPY.leaveConfirm}
              </button>
            </div>
          }
        >
          <p className="text-ink-2">{PROGRAM_COPY.leaveBody}</p>
        </BottomSheet>
      ) : null}
    </div>
  );
}
