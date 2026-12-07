"use client";

import { useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import type { ProgramGoal, ProgramInfo, ProgramYou } from "@calci/shared";
import { PROGRAM_COPY, goalLabel, joinTargetLine } from "@/lib/plain";
import { programAction } from "@/server/actions/programs";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { Field, buttonClass, chipClass, iconButtonClass, inputClass } from "./form-bits";

type GoalType = ProgramGoal["type"];

/**
 * Feature 027: join (or change goal). One private goal; a protein goal without a confirmed target asks for one in
 * the same sheet; "Use the program's targets" is off by default (FR-006, FR-007, FR-024).
 */
export function ProgramJoinSheet({ program, you, mode, onClose }: { program: ProgramInfo; you: ProgramYou; mode: "join" | "goal"; onClose: () => void }) {
  const [type, setType] = useState<GoalType>(you.goal?.type ?? "lose");
  const [kg, setKg] = useState(you.goal?.type === "lose" ? you.goal.kg : 3);
  const [useSuggested, setUseSuggested] = useState(false);
  const [protein, setProtein] = useState(program.suggestedTargets ? String(program.suggestedTargets.dailyProteinTarget) : "");
  const [calories, setCalories] = useState(program.suggestedTargets ? String(program.suggestedTargets.dailyCalorieTarget) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const needsTarget = type === "protein" && !you.proteinTargetConfirmed && !useSuggested;
  const goal: ProgramGoal = type === "lose" ? { type, kg } : { type };

  const submit = () =>
    start(async () => {
      setError(null);
      const targets = needsTarget ? { dailyCalorieTarget: Number(calories), dailyProteinTarget: Number(protein) } : undefined;
      const r = await programAction(
        mode === "join"
          ? { action: "join", programId: program.programId, goal, ...(targets ? { targets } : {}), ...(useSuggested ? { useSuggestedTargets: true } : {}) }
          : { action: "goal", programId: program.programId, goal, ...(targets ? { targets } : {}) },
      );
      if (r.ok) onClose();
      else setError(r.error);
    });

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{mode === "join" ? PROGRAM_COPY.joinTitle : PROGRAM_COPY.changeGoal}</h2>
      <SheetClose />
    </div>
  );
  const footer = (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <button type="button" disabled={pending} onClick={submit} className={buttonClass}>
        {mode === "join" ? PROGRAM_COPY.joinConfirm : PROGRAM_COPY.saveGoal}
      </button>
    </div>
  );

  return (
    <BottomSheet open onClose={onClose} label={mode === "join" ? PROGRAM_COPY.joinTitle : PROGRAM_COPY.changeGoal} header={header} footer={footer}>
      <div className="flex flex-col gap-5">
        {mode === "join" ? <p className="text-sm text-ink-2">{joinTargetLine(you.target, you.windowDays, program.lengthDays)}</p> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{PROGRAM_COPY.goalTitle}</legend>
          <div className="flex flex-wrap gap-2">
            {(["lose", "protein", "habit"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={chipClass(type === t)}>
                {goalLabel(t === "lose" ? { type: t, kg } : { type: t })}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">{PROGRAM_COPY.goalPrivate}</p>
        </fieldset>

        {type === "lose" ? (
          <div className="flex items-center gap-2" role="group" aria-label="Kilograms to lose">
            <button type="button" onClick={() => setKg((v) => Math.max(0.5, v - 0.5))} aria-label="Decrease by 0.5 kg" className={iconButtonClass}>
              <Minus aria-hidden size={18} strokeWidth={1.75} />
            </button>
            <output aria-live="polite" className="min-w-20 text-center text-xl font-semibold tabular-nums">
              {kg} kg
            </output>
            <button type="button" onClick={() => setKg((v) => Math.min(10, v + 0.5))} aria-label="Increase by 0.5 kg" className={iconButtonClass}>
              <Plus aria-hidden size={18} strokeWidth={1.75} />
            </button>
          </div>
        ) : null}

        {mode === "join" && program.suggestedTargets ? (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={useSuggested} onChange={(e) => setUseSuggested(e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
            <span>
              {PROGRAM_COPY.useTargets} ({program.suggestedTargets.dailyCalorieTarget.toLocaleString("en")} kcal · {program.suggestedTargets.dailyProteinTarget} g protein)
            </span>
          </label>
        ) : null}

        {needsTarget ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 font-medium">{PROGRAM_COPY.proteinConfirm}</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field id="pj-cal" label="Calories a day">
                <input id="pj-cal" inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} className={inputClass} />
              </Field>
              <Field id="pj-pro" label="Protein a day (g)">
                <input id="pj-pro" inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} className={inputClass} />
              </Field>
            </div>
          </fieldset>
        ) : null}
      </div>
    </BottomSheet>
  );
}
