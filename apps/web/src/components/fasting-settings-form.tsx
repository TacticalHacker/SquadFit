"use client";

import { Minus, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { DAILY_FAST_MIN_HOURS, FASTING_CAP_HOURS, FASTING_PLANS, type FastingSettings } from "@calci/shared";
import { saveFastingSettings } from "@/server/actions/fasting";
import type { ActionState } from "@/server/actions/state";
import { FASTING_COPY, fastingPlanLabel } from "@/lib/plain";
import { FormMessage, buttonClass, iconButtonClass, inputClass, noticeWarnClass, segmentClass, segmentGroupClass } from "./form-bits";

const initialState: ActionState = {};

/** Fasting tracker: off by default; the safety note shows once, when it is first turned on. */
export function FastingSettingsForm({ initial }: { initial: FastingSettings }) {
  const [state, action, pending] = useActionState(saveFastingSettings, initialState);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [plan, setPlan] = useState(initial.plan);
  const [dailyHours, setDailyHours] = useState(initial.dailyHours);
  const stepDaily = (dir: 1 | -1) => setDailyHours((h) => Math.min(FASTING_CAP_HOURS, Math.max(DAILY_FAST_MIN_HOURS, h + dir)));

  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          name="enabled"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-accent"
        />
        <span className="flex flex-col">
          <span className="text-sm font-medium text-ink">{FASTING_COPY.setting}</span>
          <span className="text-sm text-muted">{FASTING_COPY.settingHint}</span>
        </span>
      </label>

      {enabled && !initial.noteSeen ? (
        <p role="note" className={noticeWarnClass}>
          {FASTING_COPY.safety}
        </p>
      ) : null}

      {/* Kept in the form while off so the choices survive turning it off and on. */}
      <div className={enabled ? "flex flex-col gap-5" : "hidden"}>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-medium text-ink">{FASTING_COPY.plan}</legend>
          <div className={`grid-cols-5 ${segmentGroupClass}`}>
            {FASTING_PLANS.map((p) => (
              <label key={p} className={`cursor-pointer text-center ${segmentClass(plan === p)}`}>
                <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
                {fastingPlanLabel(p)}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">{plan === "daily" ? FASTING_COPY.dailyHint : FASTING_COPY.planHint}</p>
        </fieldset>

        {/* Kept in the form for every plan so the Daily fast hours survive switching plans. */}
        <input type="hidden" name="dailyHours" value={dailyHours} />
        {plan === "daily" ? (
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-ink">{FASTING_COPY.dailyHours}</span>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => stepDaily(-1)} disabled={dailyHours <= DAILY_FAST_MIN_HOURS} aria-label={FASTING_COPY.dailyShorter} className={iconButtonClass}>
                <Minus aria-hidden size={18} strokeWidth={1.75} />
              </button>
              <span className="min-w-12 text-center text-lg font-semibold tabular-nums" aria-live="polite">
                {dailyHours} h
              </span>
              <button type="button" onClick={() => stepDaily(1)} disabled={dailyHours >= FASTING_CAP_HOURS} aria-label={FASTING_COPY.dailyLonger} className={iconButtonClass}>
                <Plus aria-hidden size={18} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        ) : null}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">{FASTING_COPY.opensAt}</span>
          <input
            type="time"
            name="windowOpensAt"
            defaultValue={initial.windowOpensAt ?? ""}
            aria-invalid={state.fields?.windowOpensAt ? true : undefined}
            className={`w-36 ${inputClass}`}
          />
          <span className="text-sm text-muted">{FASTING_COPY.opensAtHint}</span>
        </label>

        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="showToSquad" defaultChecked={initial.showToSquad} className="mt-1 size-5 shrink-0 accent-accent" />
          <span className="flex flex-col">
            <span className="text-sm font-medium text-ink">{FASTING_COPY.squad}</span>
            <span className="text-sm text-muted">{FASTING_COPY.squadHint}</span>
          </span>
        </label>
      </div>

      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Saving…" : FASTING_COPY.save}
        </button>
      </div>
    </form>
  );
}
