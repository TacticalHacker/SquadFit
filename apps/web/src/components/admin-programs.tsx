"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { PROGRAM_LIMITS as L, defaultClearDays, type AdminProgram, type ProgramInput } from "@calci/shared";
import { PROGRAM_COPY, checksLine, shortDate } from "@/lib/plain";
import { LEAN_CUT_TEMPLATE } from "@/lib/program-templates";
import { createProgram, updateProgram } from "@/server/actions/programs";
import {
  Field,
  badgeClass,
  buttonClass,
  cardClass,
  dangerLinkClass,
  iconButtonClass,
  inputClass,
  noticeErrorClass,
  secondaryButtonClass,
} from "./form-bits";

type Draft = {
  name: string;
  pitch: string;
  startDate: string;
  lengthDays: string;
  meals: boolean;
  mealsMin: string;
  moved: boolean;
  protein: boolean;
  steps: boolean;
  stepsMin: string;
  clearDays: string;
  sections: { title: string; body: string }[];
  weekFocus: string;
  targets: boolean;
  kcal: string;
  proteinG: string;
};

const blank = (startDate: string): Draft => ({
  name: "",
  pitch: "",
  startDate,
  lengthDays: "30",
  meals: true,
  mealsMin: "2",
  moved: true,
  protein: false,
  steps: false,
  stepsMin: "8000",
  clearDays: String(defaultClearDays(30)),
  sections: [{ title: "", body: "" }],
  weekFocus: "",
  targets: false,
  kcal: "",
  proteinG: "",
});

const fromInput = (p: ProgramInput): Draft => ({
  name: p.name,
  pitch: p.pitch,
  startDate: p.startDate,
  lengthDays: String(p.lengthDays),
  meals: !!p.checks.meals,
  mealsMin: String(p.checks.meals?.min ?? 2),
  moved: !!p.checks.moved,
  protein: !!p.checks.protein,
  steps: !!p.checks.steps,
  stepsMin: String(p.checks.steps?.min ?? 8000),
  clearDays: String(p.clearDays),
  sections: p.sections.map((s) => ({ ...s })),
  weekFocus: p.weekFocus.join("\n"),
  targets: !!p.suggestedTargets,
  kcal: p.suggestedTargets ? String(p.suggestedTargets.dailyCalorieTarget) : "",
  proteinG: p.suggestedTargets ? String(p.suggestedTargets.dailyProteinTarget) : "",
});

function toInput(d: Draft): ProgramInput {
  return {
    name: d.name,
    pitch: d.pitch,
    startDate: d.startDate,
    lengthDays: Number(d.lengthDays),
    checks: {
      ...(d.meals ? { meals: { min: Number(d.mealsMin) } } : {}),
      ...(d.moved ? { moved: true as const } : {}),
      ...(d.protein ? { protein: true as const } : {}),
      ...(d.steps ? { steps: { min: Number(d.stepsMin) } } : {}),
    },
    clearDays: Number(d.clearDays),
    sections: d.sections.filter((s) => s.title.trim() || s.body.trim()),
    weekFocus: d.weekFocus
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
    suggestedTargets: d.targets ? { dailyCalorieTarget: Number(d.kcal), dailyProteinTarget: Number(d.proteinG) } : null,
  };
}

const STATUS_LABEL: Record<AdminProgram["status"], string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  live: "Live",
  settling: "Settling",
  ended: "Ended",
  cancelled: "Cancelled",
};

/** Feature 027 (US2, FR-001–FR-003): admins create, publish, edit, cancel and delete programs. The API enforces the rules. */
export function AdminPrograms({ programs, today }: { programs: AdminProgram[]; today: string }) {
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft; updatedAt?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [pending, start] = useTransition();
  /** Destructive actions need a second tap ("Tap again to …"). */
  const twice = (key: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (armed !== key) return setArmed(key);
    setArmed(null);
    run(fn);
  };

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Couldn't save.");
    });

  if (editing) {
    return (
      <ProgramForm
        initial={editing.draft}
        isNew={editing.id === null}
        onCancel={() => setEditing(null)}
        onSave={async (input) => {
          const r = editing.id === null ? await createProgram(input) : await updateProgram(editing.id, { action: "edit", expectedUpdatedAt: editing.updatedAt!, input });
          if (r.ok) setEditing(null);
          return r;
        }}
      />
    );
  }

  return (
    <section aria-labelledby="admin-programs" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="admin-programs" className="text-xl font-semibold">
          {PROGRAM_COPY.admin}
        </h2>
        <button type="button" onClick={() => setEditing({ id: null, draft: blank(today) })} className={buttonClass}>
          <Plus aria-hidden size={18} strokeWidth={1.75} />
          {PROGRAM_COPY.newProgram}
        </button>
      </div>
      {error ? (
        <p role="alert" className={noticeErrorClass}>
          {error}
        </p>
      ) : null}
      {programs.length === 0 ? <p className="text-sm text-muted">No programs yet.</p> : null}
      <ul className="flex flex-col gap-2">
        {programs.map((p) => {
          const at = p.updatedAt;
          return (
            <li key={p.programId} className={`${cardClass} flex flex-col gap-2 p-4`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="text-sm text-muted tabular-nums">{`${shortDate(p.startDate)} – ${shortDate(p.endDate)} · ${p.lengthDays} days · ${p.joined} in`}</p>
                  <p className="text-sm text-ink-2">{checksLine(p.checks)}</p>
                </div>
                <span className={badgeClass}>{STATUS_LABEL[p.status]}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.status !== "ended" && p.status !== "cancelled" ? (
                  <button
                    type="button"
                    onClick={() => setEditing({ id: p.programId, draft: fromInput({ ...p, suggestedTargets: p.suggestedTargets }), updatedAt: at })}
                    className={`${secondaryButtonClass} text-sm`}
                  >
                    Edit
                  </button>
                ) : null}
                {p.status === "draft" ? (
                  <button type="button" disabled={pending} onClick={() => run(() => updateProgram(p.programId, { action: "publish", expectedUpdatedAt: at }))} className={`${buttonClass} text-sm`}>
                    Publish
                  </button>
                ) : null}
                {p.status === "upcoming" || p.status === "live" || p.status === "settling" ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => twice(`cancel:${p.programId}`, () => updateProgram(p.programId, { action: "cancel", expectedUpdatedAt: at }))}
                    className={dangerLinkClass}
                  >
                    {armed === `cancel:${p.programId}` ? "Tap again to cancel (members keep stickers)" : "Cancel program"}
                  </button>
                ) : null}
                {p.status === "draft" || p.status === "upcoming" ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => twice(`delete:${p.programId}`, () => updateProgram(p.programId, { action: "delete", expectedUpdatedAt: at }))}
                    className={dangerLinkClass}
                  >
                    {armed === `delete:${p.programId}` ? "Tap again to delete" : "Delete"}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ProgramForm({
  initial,
  isNew,
  onCancel,
  onSave,
}: {
  initial: Draft;
  isNew: boolean;
  onCancel: () => void;
  onSave: (input: ProgramInput) => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));
  const f = (k: string) => fields[k];

  const submit = () =>
    start(async () => {
      setError(null);
      setFields({});
      const r = await onSave(toInput(d));
      if (!r.ok) {
        setError(r.error ?? "Couldn't save.");
        setFields(r.fields ?? {});
      }
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{isNew ? PROGRAM_COPY.newProgram : "Edit program"}</h2>
        {isNew ? (
          <button type="button" onClick={() => setD({ ...fromInput(LEAN_CUT_TEMPLATE), startDate: d.startDate })} className={`${secondaryButtonClass} text-sm`}>
            Use Lean Cut template
          </button>
        ) : null}
      </div>
      <Field id="pg-name" label="Name" error={f("name")}>
        <input id="pg-name" maxLength={L.nameMax} value={d.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
      </Field>
      <Field id="pg-pitch" label="Pitch" hint="One or two sentences for the card" error={f("pitch")}>
        <textarea id="pg-pitch" rows={2} maxLength={L.pitchMax} value={d.pitch} onChange={(e) => set("pitch", e.target.value)} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="pg-start" label="Start date" hint="Squad timezone" error={f("startDate")}>
          <input id="pg-start" type="date" value={d.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} />
        </Field>
        <Field id="pg-len" label={`Length (${L.minDays}–${L.maxDays} days)`} error={f("lengthDays")}>
          <input
            id="pg-len"
            inputMode="numeric"
            value={d.lengthDays}
            onChange={(e) => {
              const n = Number(e.target.value);
              setD((prev) => ({ ...prev, lengthDays: e.target.value, ...(Number.isInteger(n) && n >= L.minDays && n <= L.maxDays ? { clearDays: String(defaultClearDays(n)) } : {}) }));
            }}
            className={inputClass}
          />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">A day counts when the member…</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={d.meals} onChange={(e) => set("meals", e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          logs at least
          <input aria-label="Meals" inputMode="numeric" value={d.mealsMin} onChange={(e) => set("mealsMin", e.target.value)} className={`${inputClass} w-16`} />
          meals
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={d.moved} onChange={(e) => set("moved", e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          moves (a workout or their step goal)
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={d.protein} onChange={(e) => set("protein", e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          hits their protein target
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={d.steps} onChange={(e) => set("steps", e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          walks at least
          <input aria-label="Steps" inputMode="numeric" value={d.stepsMin} onChange={(e) => set("stepsMin", e.target.value)} className={`${inputClass} w-24`} />
          steps
        </label>
        {f("checks") ? <p className="text-sm text-danger">{f("checks")}</p> : null}
      </fieldset>

      <Field id="pg-clear" label="Days to clear" hint="Scales down for late joiners" error={f("clearDays")}>
        <input id="pg-clear" inputMode="numeric" value={d.clearDays} onChange={(e) => set("clearDays", e.target.value)} className={`${inputClass} w-24`} />
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">The plan (plain text, suggestions only)</legend>
        {d.sections.map((s, i) => (
          <div key={i} className={`${cardClass} flex flex-col gap-2 p-3`}>
            <div className="flex items-center gap-2">
              <input
                aria-label={`Section ${i + 1} title`}
                placeholder="Title"
                maxLength={L.sectionTitleMax}
                value={s.title}
                onChange={(e) => set("sections", d.sections.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                className={inputClass}
              />
              <button
                type="button"
                aria-label={`Remove section ${i + 1}`}
                disabled={d.sections.length <= 1}
                onClick={() => set("sections", d.sections.filter((_, j) => j !== i))}
                className={iconButtonClass}
              >
                <Trash2 aria-hidden size={18} strokeWidth={1.75} />
              </button>
            </div>
            <textarea
              aria-label={`Section ${i + 1} text`}
              rows={4}
              maxLength={L.sectionBodyMax}
              value={s.body}
              onChange={(e) => set("sections", d.sections.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))}
              className={inputClass}
            />
          </div>
        ))}
        {d.sections.length < L.maxSections ? (
          <button type="button" onClick={() => set("sections", [...d.sections, { title: "", body: "" }])} className={`${secondaryButtonClass} self-start text-sm`}>
            <Plus aria-hidden size={16} strokeWidth={1.75} />
            Add section
          </button>
        ) : null}
        {f("sections") ? <p className="text-sm text-danger">{f("sections")}</p> : null}
      </fieldset>

      <Field id="pg-weeks" label="Weekly focus" hint="One line per week (optional)" error={f("weekFocus")}>
        <textarea id="pg-weeks" rows={4} value={d.weekFocus} onChange={(e) => set("weekFocus", e.target.value)} className={inputClass} />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={d.targets} onChange={(e) => set("targets", e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          Suggest daily targets
        </label>
        {d.targets ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id="pg-kcal" label="Calories a day" error={f("suggestedTargets.dailyCalorieTarget")}>
              <input id="pg-kcal" inputMode="numeric" value={d.kcal} onChange={(e) => set("kcal", e.target.value)} className={inputClass} />
            </Field>
            <Field id="pg-pro" label="Protein a day (g)" error={f("suggestedTargets.dailyProteinTarget")}>
              <input id="pg-pro" inputMode="numeric" value={d.proteinG} onChange={(e) => set("proteinG", e.target.value)} className={inputClass} />
            </Field>
          </div>
        ) : null}
      </fieldset>

      {error ? (
        <p role="alert" className={noticeErrorClass}>
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {isNew ? "Save draft" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Back
        </button>
      </div>
    </form>
  );
}
