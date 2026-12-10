"use client";

import { useActionState, useState } from "react";
import { FASTING_PLANS, type FastingSettings } from "@calci/shared";
import { saveFastingSettings } from "@/server/actions/fasting";
import type { ActionState } from "@/server/actions/state";
import { FASTING_COPY } from "@/lib/plain";
import { FormMessage, buttonClass, inputClass, noticeWarnClass, segmentClass, segmentGroupClass } from "./form-bits";

const initialState: ActionState = {};

/** Fasting tracker: off by default; the safety note shows once, when it is first turned on. */
export function FastingSettingsForm({ initial }: { initial: FastingSettings }) {
  const [state, action, pending] = useActionState(saveFastingSettings, initialState);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [plan, setPlan] = useState(initial.plan);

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
          <div className={`grid-cols-3 ${segmentGroupClass}`}>
            {FASTING_PLANS.map((p) => (
              <label key={p} className={`cursor-pointer text-center ${segmentClass(plan === p)}`}>
                <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
                {p}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">{FASTING_COPY.planHint}</p>
        </fieldset>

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
