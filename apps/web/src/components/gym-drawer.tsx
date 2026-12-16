"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  GYM_DEFAULT_DISTANCE,
  GYM_DEFAULT_INCLINE,
  GYM_DEFAULT_SPEED,
  GYM_MAX_DISTANCE,
  GYM_MIN_DISTANCE,
  GYM_MAX_INCLINE,
  GYM_MAX_REPS,
  GYM_MAX_SPEED,
  GYM_MIN_SPEED,
  GYM_MAX_SETS,
  GYM_MAX_WEIGHT,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  autosaveFor,
  drawerReducer,
  drawerToBody,
  drawerTotals,
  formatLast,
  formatWeight,
  initDrawer,
  pendingCount,
  previewPr,
  resolveDrawer,
  supportsOneArm,
  syncBody,
  variantBests,
  variantLabel,
  variantOf,
  type DrawerAction,
  type DrawerState,
  type GymExerciseView,
  type GymSaveResult,
  type PastAnswer,
  type Preset,
  type PrPreview,
  type UntickedChoice,
} from "@calci/shared";
import { prHaptic } from "@/lib/haptics";
import { EQUIPMENT_COPY, OFFLINE_COPY, PAST_COPY, SYNC_COPY, UNTICKED_COPY, kg, prAnnounce, untickedTitle } from "@/lib/plain";
import { useGymSync } from "@/lib/gym-sync";
import { send } from "@/lib/send";
import { browserStorage, clearDraft, loadDraft, saveDraft } from "@/lib/gym-draft";
import { answerPastLogs, removeGymEntry, saveGymEntry } from "@/server/actions/gym";
import { confirmJump } from "@/server/actions/squad";
import { AlertTriangle, Check, Minus, Plus, Star } from "lucide-react";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, chipClass, dangerLinkClass, noticeErrorClass, noticeWarnClass, secondaryButtonClass } from "./form-bits";
import { InfoTip } from "./info-tip";
import { PrSummaryLine } from "./pr-badge";
import { NumberField, Stepper } from "./stepper";

const DRAFT_DEBOUNCE_MS = 300;
const nf = new Intl.NumberFormat("en");
const km = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

/** Feature 019: the live PR check (every set with weight and reps, ticked or not). */
const prOf = (exercise: GymExerciseView, s: DrawerState): PrPreview | null =>
  s.mode === "strength" ? previewPr(exercise.bests ?? null, s.rows) : null;
const prKey = (p: PrPreview | null) => (p ? `${p.setIndex}:${p.type}:${p.value}` : null);

/** A locked day shows ticked sets only: unticked ones are drafts that never counted (feature 025). */
function freshState(exercise: GymExerciseView, editable: boolean, preset: Preset | null = null): DrawerState {
  const entry = !editable && exercise.entry?.sets ? { ...exercise.entry, sets: exercise.entry.sets.filter((s) => s.completed) } : exercise.entry;
  // On an editable day last time's sets also fill in the rows not saved yet (logging set by set).
  return initDrawer({ exercise, entry, last: exercise.entry && !editable ? null : exercise.last, preset });
}

/**
 * One exercise on one day (US1, US2, US4). Strength: a tick saves the set (feature 031) through `useGymSync`, and
 * Done closes; cardio still saves with Save. Unsaved changes are kept as an on-device draft (FR-023). Totals in the
 * footer use the same shared functions the server uses to store them (FR-013, FR-014).
 */
export function GymDrawer({
  exercise,
  date,
  editable,
  username,
  bodyWeightKg,
  preset,
  onClose,
  onSynced,
  onSessionEnd,
  onAnswered,
}: {
  exercise: GymExerciseView;
  date: string;
  editable: boolean;
  username: string;
  /** Own effective body weight, for the treadmill calorie preview (the server computes the stored value). */
  bodyWeightKg: number;
  /** Feature 029: equipment and arm setting implied by the old name the member searched for. */
  preset: Preset | null;
  onClose: () => void;
  /** Feature 031: each save as it returns (the exercise's entry and the day's totals). No toast, no refresh. */
  onSynced: (result: GymSaveResult) => void;
  /** Once per drawer, after it closed and its last save returned: the summed result (toast, one refresh), or null. */
  onSessionEnd: (merged: GymSaveResult | null) => void;
  /** The past-log answer was saved: reload the view. */
  onAnswered: () => void;
}) {
  const id = exercise.exerciseId;
  // Read the draft once, on the client (the drawer is only ever mounted after a tap or after hydration).
  const [initialDraft] = useState(() => loadDraft(browserStorage(), username, date, id));
  const [state, setState] = useState<DrawerState>(() => {
    const draft = editable ? initialDraft?.state : null;
    return draft ? initDrawer({ exercise, draft, preset }) : freshState(exercise, editable, editable ? preset : null);
  });
  const [hasDraft, setHasDraft] = useState(initialDraft !== null);
  const [locked, setLocked] = useState(!editable);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // Feature 025: the "N sets not ticked" sheet, asked before leaving with edited, unticked sets.
  const [askUnticked, setAskUnticked] = useState(false);
  // Feature 010: an unusual jump the member can confirm; confirming makes the set count for PRs and the Lift board.
  const [jumpFlag, setJumpFlag] = useState(exercise.entry?.jumpFlag ?? false);
  const [pending, startTransition] = useTransition();
  const [initialBase] = useState<string | null>(() => (initialDraft ? initialDraft.baseUpdatedAt : (exercise.entry?.updatedAt ?? null)));
  const baseUpdatedAt = useRef<string | null>(initialBase);
  const strength = exercise.kind === "strength";
  // What the server holds as the drawer opens: a body equal to it is never sent again.
  const [savedBody] = useState(() => (strength && exercise.entry ? JSON.stringify(syncBody(initDrawer({ exercise, entry: exercise.entry }))) : null));
  const startUnsent = Boolean(editable && strength && initialDraft?.unsent);
  const sync = useGymSync({
    date,
    exerciseId: id,
    username,
    enabled: strength && !locked,
    savedBody,
    baseUpdatedAt: initialBase,
    startUnsent,
    onSynced: (r) => {
      baseUpdatedAt.current = r.entry?.updatedAt ?? null;
      setHasDraft(false); // the draft the drawer opened with is on the server now
      setError(null);
      onSynced(r);
    },
    onRefused: (f) => {
      if (f.code === "DAY_LOCKED") setLocked(true);
      setError(f.error);
    },
    onSessionEnd,
  });

  // Feature 019: the haptic fires inside the tap that made a new PR (browsers ignore it later); a restored draft never buzzes.
  const latest = useRef(state);
  const buzzedKey = useRef(prKey(prOf(exercise, state)));
  const dispatch = (action: DrawerAction) => {
    if (locked) return;
    const prev = latest.current;
    const next = drawerReducer(prev, action);
    latest.current = next;
    const key = prKey(prOf(exercise, next));
    if (key && key !== buzzedKey.current) prHaptic();
    buzzedKey.current = key;
    setState(next);
    // Feature 031: a tick (or an edit of a ticked set) saves on its own, after a short pause.
    if (autosaveFor(prev, next, action)) sync.schedule(next);
  };
  const pr = useMemo(() => prOf(exercise, state), [exercise, state]);

  // Persist unsaved changes on the device, debounced (FR-023); a draft an automatic save couldn't send stays "unsent".
  // The "Unsaved draft" notice is only for a draft the drawer opened with, so it doesn't flicker between ticks.
  const unsent = sync.status === "unsent";
  useEffect(() => {
    if (locked || !state.dirty) return;
    const t = setTimeout(() => {
      saveDraft(browserStorage(), username, date, id, state, baseUpdatedAt.current, new Date().toISOString(), { unsent });
    }, DRAFT_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [state, locked, username, date, id, unsent]);

  // Leaving the app before the debounce ran (lock screen between sets): write the draft now, timers may not run.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "visible" || locked || !latest.current.dirty) return;
      saveDraft(browserStorage(), username, date, id, latest.current, baseUpdatedAt.current, new Date().toISOString(), { unsent });
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, [locked, username, date, id, unsent]);

  // Feature 031: opened with sets an earlier save couldn't send: send them now.
  useEffect(() => {
    if (startUnsent) sync.flush(latest.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  const dropDraft = () => {
    clearDraft(browserStorage(), username, date, id);
    setHasDraft(false);
  };

  const discard = () => {
    dropDraft();
    baseUpdatedAt.current = exercise.entry?.updatedAt ?? null;
    const fresh = freshState(exercise, !locked);
    latest.current = fresh;
    buzzedKey.current = prKey(prOf(exercise, fresh));
    setState(fresh);
    setError(null);
  };

  const finish = (call: () => ReturnType<typeof saveGymEntry>) => {
    setError(null);
    startTransition(async () => {
      const r = await send(call, OFFLINE_COPY.sets);
      if (!r.ok && r.code === "NETWORK" && !locked && latest.current.dirty) {
        // No signal: keep what's on screen on this phone now, not after the debounce, and leave the sheet open.
        saveDraft(browserStorage(), username, date, id, latest.current, baseUpdatedAt.current, new Date().toISOString());
        setHasDraft(true);
      }
      if (r.ok) {
        dropDraft();
        onSynced(r.result);
        sync.close(r.result);
        onClose();
        return;
      }
      if (r.code === "DAY_LOCKED") setLocked(true);
      setError(r.error);
    });
  };

  // Closing keeps unsaved values as a draft right away, without waiting for the debounce (FR-023). Strength: anything
  // the server doesn't have yet is sent now (feature 031) and the session's toast follows when it returns.
  const close = () => {
    if (strength && !locked) {
      sync.finish(latest.current);
    } else {
      if (!locked && state.dirty) saveDraft(browserStorage(), username, date, id, state, baseUpdatedAt.current, new Date().toISOString());
      sync.close();
    }
    onClose();
  };

  const looksRight = () => {
    if (!exercise.entry) return;
    const updatedAt = exercise.entry.updatedAt;
    setError(null);
    startTransition(async () => {
      const r = await send(() => confirmJump(date, id, updatedAt));
      if (r.ok) setJumpFlag(false);
      else setError(r.error);
    });
  };

  const untickedCount = locked ? 0 : pendingCount(state);
  /** Leaving (any close path) with edited, unticked sets asks first; untouched prefills are simply dropped. */
  const beforeClose = () => {
    if (untickedCount === 0) return true;
    setAskUnticked(true);
    return false;
  };

  /** The server's copy, removed: a waiting automatic save is cancelled first so it can't write the entry back. */
  const removeEntry = () =>
    finish(async () => {
      await sync.stop();
      return removeGymEntry(date, id);
    });

  /** Saves the rows left after the prompt and closes; no rows left removes the day's entry (or just closes). */
  const commit = (next: DrawerState) => {
    if (next.mode === "strength" && next.rows.length === 0) {
      if (exercise.entry) {
        removeEntry();
        return;
      }
      dropDraft();
      sync.close();
      onClose();
      return;
    }
    if (strength) {
      latest.current = next;
      sync.finish(next);
      onClose();
      return;
    }
    finish(() => saveGymEntry(date, id, drawerToBody(next)));
  };

  const choose = (choice: UntickedChoice) => {
    setAskUnticked(false);
    commit(resolveDrawer(state, choice));
  };

  /** Strength: Done (feature 031; ticks are already saved). Cardio: Save. */
  const save = () => {
    if (untickedCount > 0) {
      setAskUnticked(true);
      return;
    }
    if (strength) {
      close();
      return;
    }
    commit(state);
  };
  const answer = (pastLogs: PastAnswer) => {
    setError(null);
    startTransition(async () => {
      const r = await send(() => answerPastLogs(date, id, pastLogs));
      if (!r.ok) return void setError(r.error);
      dropDraft();
      onAnswered();
    });
  };

  const remove = () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    removeEntry();
  };

  const totals = drawerTotals(state, { ...exercise, bodyWeightKg });
  const savedElsewhere =
    hasDraft && exercise.entry !== null && initialDraft !== null && initialDraft.baseUpdatedAt !== exercise.entry.updatedAt;
  const lastTop = exercise.last?.top;
  const variant = variantOf(state);
  const baseline = state.mode === "strength" && variant !== null && exercise.bests != null && variantBests(exercise.bests, variant)?.sessions === 0;

  const header = (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg font-semibold">{exercise.name}</h2>
        <p className="text-xs text-muted">
          {MUSCLE_GROUP_LABELS[exercise.group]}
          {lastTop ? <span className="ml-2">{formatLast(lastTop)}</span> : null}
          {exercise.kind === "cardio" && exercise.last ? (
            <span className="ml-2">
              Last: {exercise.last.minutes} min
              {exercise.last.inclinePct != null ? ` · ${nf.format(exercise.last.inclinePct)}%` : ""}
              {exercise.last.speedKmh != null ? ` · ${nf.format(exercise.last.speedKmh)} km/h` : ""}
              {exercise.last.distanceKm != null ? ` · ${km.format(exercise.last.distanceKm)} km` : ""}
            </span>
          ) : null}
        </p>
      </div>
      <SheetClose />
    </div>
  );

  const footer = (
    <div className="flex flex-col gap-2">
      <PrSummaryLine preview={pr} baseline={baseline} volumeKg={totals.volumeKg}>
        {totals.volumeKg !== null ? (
          <>
            <span className="font-semibold text-accent">{nf.format(totals.volumeKg)} kg</span> volume ·{" "}
          </>
        ) : null}
        ~{totals.minutes} min · ~{totals.calories} kcal
      </PrSummaryLine>
      <p className="sr-only" aria-live="polite">
        {/* A polite region reads only changes, so a PR is announced once and a restored draft isn't. */}
        {pr ? prAnnounce(pr) : ""}
      </p>
      {locked ? (
        <p className={`text-center ${noticeWarnClass}`}>This day can no longer be edited</p>
      ) : (
        <>
          {strength ? (
            // Feature 031: the quiet save status, at a fixed height so Done never moves.
            <p aria-live="polite" className={`min-h-4 text-center text-xs leading-4 ${unsent ? "text-warning" : "text-muted"}`}>
              {sync.status === "saving" ? SYNC_COPY.saving : sync.status === "saved" ? SYNC_COPY.saved : unsent ? SYNC_COPY.unsent : ""}
            </p>
          ) : null}
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className={`min-h-12 w-full touch-manipulation text-base ${buttonClass}`}
          >
            {strength ? SYNC_COPY.done : pending ? "Saving…" : exercise.entry ? "Save changes" : "Save"}
          </button>
          {exercise.entry ? (
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className={`touch-manipulation ${dangerLinkClass}`}
            >
              {confirmRemove ? "Tap again to remove from this day" : "Remove from this day"}
            </button>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <>
    <BottomSheet open onClose={close} onBeforeClose={beforeClose} label={`${exercise.name} sets`} header={header} footer={footer}>
      <div className="flex flex-col gap-3">
        {hasDraft && !locked ? (
          <div className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-3 py-1 text-sm text-ink">
            <span className="flex-1">
              Unsaved draft{savedElsewhere ? " · a saved version also exists" : ""}
            </span>
            <button type="button" onClick={discard} className={`touch-manipulation ${dangerLinkClass}`}>
              Discard draft
            </button>
          </div>
        ) : null}

        {jumpFlag && exercise.entry && !state.dirty ? (
          <div className={`flex flex-col gap-2 ${noticeWarnClass}`}>
            <p className="flex items-start gap-2">
              <AlertTriangle aria-hidden size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warning" />
              <span>
                <span className="font-medium">Unusual jump, check this set.</span> It won&apos;t count as a PR until you confirm.
              </span>
            </p>
            <button type="button" onClick={looksRight} disabled={pending} className={`touch-manipulation self-start ${secondaryButtonClass}`}>
              Looks right
            </button>
          </div>
        ) : null}

        {exercise.pastQuestion ? (
          <PastQuestion exercise={exercise} question={exercise.pastQuestion} pending={pending} onAnswer={answer} />
        ) : null}

        <div role="alert" aria-live="assertive">
          {error ? <p className={noticeErrorClass}>{error}</p> : null}
        </div>

        {state.mode === "cardio" ? (
          <CardioBody state={state} disabled={locked} dispatch={dispatch} onError={setError} name={exercise.name} treadmill={exercise.treadmill} distance={exercise.distance} />
        ) : (
          <StrengthBody state={state} options={exercise.equipmentOptions ?? []} disabled={locked} dispatch={dispatch} onError={setError} prSet={pr?.setIndex ?? null} />
        )}
      </div>
    </BottomSheet>
    <BottomSheet
      open={askUnticked}
      onClose={() => setAskUnticked(false)}
      label={untickedTitle(untickedCount)}
      header={
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold">{untickedTitle(untickedCount)}</h2>
          <SheetClose />
        </div>
      }
      footer={
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => choose("done")} disabled={pending} className={`min-h-12 w-full touch-manipulation ${buttonClass}`}>
            {UNTICKED_COPY.done}
          </button>
          <button type="button" onClick={() => choose("draft")} disabled={pending} className={`min-h-12 w-full touch-manipulation ${secondaryButtonClass}`}>
            {UNTICKED_COPY.draft}
          </button>
          <button type="button" onClick={() => choose("discard")} disabled={pending} className={`min-h-11 touch-manipulation ${dangerLinkClass}`}>
            {UNTICKED_COPY.discard}
          </button>
        </div>
      }
    >
      <p className="text-sm text-muted">{UNTICKED_COPY.body}</p>
    </BottomSheet>
    </>
  );
}

/** Feature 029 (FR-020): asked once per exercise, about old sets whose kg could mean different things. */
function PastQuestion({
  exercise,
  question,
  pending,
  onAnswer,
}: {
  exercise: GymExerciseView;
  question: { weightKg: number; reps: number };
  pending: boolean;
  onAnswer: (a: PastAnswer) => void;
}) {
  const choices: [PastAnswer, string][] = [
    ["perDumbbell", PAST_COPY.perDumbbell],
    ["bothDumbbells", PAST_COPY.bothDumbbells],
    ["other", exercise.equipmentOptions?.includes("barbell") ? PAST_COPY.barbell : PAST_COPY.cable],
  ];
  return (
    <section aria-label={PAST_COPY.title(exercise.name)} className="flex flex-col gap-2 rounded-md border border-line bg-surface-2 p-3">
      <p className="text-sm text-ink">
        {PAST_COPY.title(exercise.name)}{" "}
        <span className="font-semibold tabular-nums">
          {kg(question.weightKg)} × {question.reps}
        </span>
        . {PAST_COPY.ask}
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map(([value, label]) => (
          <button key={value} type="button" disabled={pending} onClick={() => onAnswer(value)} className={`touch-manipulation ${secondaryButtonClass}`}>
            {label}
          </button>
        ))}
        <button type="button" disabled={pending} onClick={() => onAnswer("skip")} className="min-h-11 touch-manipulation px-2 text-sm text-muted underline underline-offset-4">
          {PAST_COPY.skip}
        </button>
      </div>
    </section>
  );
}

function StrengthBody({
  state,
  options,
  disabled,
  dispatch,
  onError,
  prSet,
}: {
  state: DrawerState;
  /** Feature 029: the chips this exercise offers. */
  options: NonNullable<GymExerciseView["equipmentOptions"]>;
  disabled: boolean;
  dispatch: (a: DrawerAction) => void;
  onError: (m: string | null) => void;
  /** Feature 019: the set behind the PR badge (★ at the end of its row). */
  prSet: number | null;
}) {
  const chip = state.equipment;
  const copy = chip ? EQUIPMENT_COPY[chip] : null;
  const canRemove = state.rows.length > 1 && !state.rows[state.rows.length - 1]!.completed;
  return (
    <>
      {chip ? (
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Equipment" className="no-scrollbar -my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1">
            {options.map((o) => (
              <button key={o} type="button" disabled={disabled} aria-pressed={o === chip} onClick={() => dispatch({ type: "equipment", value: o })} className={chipClass(o === chip, true)}>
                {EQUIPMENT_LABELS[o]}
              </button>
            ))}
          </div>
          {supportsOneArm(chip) ? (
            <button type="button" disabled={disabled} aria-pressed={state.oneArm === true} onClick={() => dispatch({ type: "oneArm", value: !state.oneArm })} className={chipClass(state.oneArm === true, true)}>
              {state.oneArm ? EQUIPMENT_COPY.oneArm : EQUIPMENT_COPY.bothArms}
            </button>
          ) : null}
        </div>
      ) : null}

      {copy ? (
        <p className="-my-2 flex items-center text-sm text-ink-2">
          <span className="min-w-0">{copy.header}</span>
          <InfoTip title={copy.header} text={copy.tip} />
        </p>
      ) : null}
      <div className="eyebrow flex items-center gap-1 whitespace-nowrap rounded-md bg-surface-2 px-1 py-1.5">
        <span className="w-3 text-center">#</span>
        <span className="flex-1 text-center">kg</span>
        <span className="flex-1 text-center">{state.oneArm ? "Reps per arm" : "Reps"}</span>
        <span className="w-11 text-center">Done</span>
      </div>

      <ol className="flex flex-col divide-y divide-line border-b border-line">
        {state.rows.map((row, i) => {
          const n = i + 1;
          const suffix = row.equipment === "dumbbell" ? (row.oneArm ? "×1" : "×2") : row.equipment === "bodyweight" ? "+BW" : null;
          // A ticked set keeps its own equipment when the chip changes: say which it was.
          const other = row.equipment && (row.equipment !== chip || Boolean(row.oneArm) !== Boolean(state.oneArm)) ? variantLabel(row) : null;
          const note = [other ?? suffix].filter(Boolean).join(" ");
          return (
            <li
              key={i}
              className="relative flex items-start gap-1 py-1.5"
            >
              {prSet === i ? (
                <Star aria-hidden size={12} strokeWidth={1.75} className="fade-in absolute right-0 top-0.5 fill-accent-fill text-accent" />
              ) : null}
              <span className={`w-3 shrink-0 pt-3 text-center text-sm tabular-nums ${row.completed ? "font-semibold text-ink" : "text-muted"}`}>{n}</span>
              <div className="flex flex-1 flex-col items-center">
                <Stepper
                  tight
                  label={`set ${n} weight`}
                  onDec={() => dispatch({ type: "weight", index: i, delta: -1 })}
                  onInc={() => dispatch({ type: "weight", index: i, delta: 1 })}
                  decDisabled={disabled || row.weightKg <= 0}
                  incDisabled={disabled || row.weightKg >= GYM_MAX_WEIGHT}
                >
                  <NumberField
                    value={row.weightKg}
                    display={row.equipment ? String(row.weightKg) : formatWeight(row.weightKg)}
                    field="weight"
                    label={`Set ${n} weight in kg`}
                    widthClass="w-11"
                    disabled={disabled}
                    onCommit={(value) => dispatch({ type: "setWeight", index: i, value })}
                    onError={onError}
                  />
                </Stepper>
                {note ? <span className="text-xs text-muted">{note}</span> : null}
              </div>
              <div className="flex flex-1 justify-center">
                <Stepper
                  tight
                  label={`set ${n} reps`}
                  onDec={() => dispatch({ type: "reps", index: i, delta: -1 })}
                  onInc={() => dispatch({ type: "reps", index: i, delta: 1 })}
                  decDisabled={disabled || row.reps <= 1}
                  incDisabled={disabled || row.reps >= GYM_MAX_REPS}
                >
                  <NumberField
                    value={row.reps}
                    display={String(row.reps)}
                    field="reps"
                    label={`Set ${n} reps`}
                    widthClass="w-8"
                    disabled={disabled}
                    onCommit={(value) => dispatch({ type: "setReps", index: i, value })}
                    onError={onError}
                  />
                </Stepper>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => dispatch({ type: "toggleDone", index: i })}
                aria-pressed={row.completed}
                aria-label={`Set ${n} done`}
                className="grid min-h-11 min-w-11 touch-manipulation place-items-center rounded-md"
              >
                {/* An ink tick in a logbook box: empty until done, solid when done, readable at arm's length. */}
                <span
                  aria-hidden
                  className={`grid size-7 place-items-center rounded-md border-[1.5px] transition-colors duration-150 ${
                    row.completed ? "border-ink bg-ink text-paper" : "border-muted bg-surface"
                  }`}
                >
                  {row.completed ? <Check size={18} strokeWidth={2.25} /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {!disabled ? (
        <div className="-mt-2 flex">
          {state.rows.length < GYM_MAX_SETS ? (
            // The next set where the thumb already is; it copies the last set.
            <button
              type="button"
              onClick={() => dispatch({ type: "addSet" })}
              className="flex min-h-11 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-md text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
            >
              <Plus aria-hidden size={16} strokeWidth={1.75} />
              Add set
            </button>
          ) : null}
          {canRemove ? (
            // Only an unticked last set: a done set is never dropped by accident.
            <button
              type="button"
              onClick={() => dispatch({ type: "removeSet" })}
              className="flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-md px-3 text-sm text-muted transition-colors duration-150 hover:bg-press hover:text-ink active:bg-press active:duration-0"
            >
              <Minus aria-hidden size={16} strokeWidth={1.75} />
              Remove set {state.rows.length}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function CardioBody({
  state,
  disabled,
  dispatch,
  onError,
  name,
  treadmill,
  distance,
}: {
  state: DrawerState;
  disabled: boolean;
  dispatch: (a: DrawerAction) => void;
  onError: (m: string | null) => void;
  name: string;
  treadmill: boolean;
  distance: boolean;
}) {
  return (
    <>
    <div className="flex flex-col items-center gap-2 rounded-md border border-line py-4">
      <span className="eyebrow">Minutes</span>
      <Stepper
        label={`${name} minutes by 5`}
        onDec={() => dispatch({ type: "minutes", delta: -1 })}
        onInc={() => dispatch({ type: "minutes", delta: 1 })}
        decDisabled={disabled || state.minutes <= 1}
        incDisabled={disabled || state.minutes >= 600}
      >
        <NumberField
          value={state.minutes}
          display={String(state.minutes)}
          field="minutes"
          label={`${name} minutes`}
          widthClass="w-16"
          disabled={disabled}
          onCommit={(value) => dispatch({ type: "setMinutes", value })}
          onError={onError}
        />
      </Stepper>
    </div>
    {treadmill ? <TreadmillFields state={state} disabled={disabled} dispatch={dispatch} onError={onError} /> : null}
    {distance ? <DistanceField state={state} disabled={disabled} dispatch={dispatch} onError={onError} /> : null}
    </>
  );
}

/** Optional distance (Outdoor Walk). Unset shows "–"; the first tap starts at 3 km. With it, calories follow the pace. */
function DistanceField({
  state,
  disabled,
  dispatch,
  onError,
}: {
  state: DrawerState;
  disabled: boolean;
  dispatch: (a: DrawerAction) => void;
  onError: (m: string | null) => void;
}) {
  const value = state.distanceKm ?? null;
  const pace = value !== null && state.minutes > 0 ? (value * 60) / state.minutes : null;
  return (
    <div className="flex flex-col items-center gap-1 rounded-md border border-line py-2">
      <span className="eyebrow">Distance km</span>
      <Stepper
        label="Distance km"
        onDec={() => dispatch({ type: "distance", delta: -1 })}
        onInc={() => dispatch({ type: "distance", delta: 1 })}
        decDisabled={disabled || value === null || value <= GYM_MIN_DISTANCE}
        incDisabled={disabled || (value !== null && value >= GYM_MAX_DISTANCE)}
      >
        <NumberField
          value={value ?? GYM_DEFAULT_DISTANCE}
          display={value === null ? "–" : km.format(value)}
          field="distance"
          label="Distance km"
          widthClass="w-16"
          unset={value === null}
          disabled={disabled}
          onCommit={(v) => dispatch({ type: "setDistance", value: v })}
          onError={onError}
        />
      </Stepper>
      {value !== null && !disabled ? (
        <span className="flex items-center gap-2 text-xs text-muted">
          {pace !== null ? <span className="tabular-nums">{pace.toFixed(1)} km/h</span> : null}
          <button type="button" onClick={() => dispatch({ type: "setDistance", value: null })} className="min-h-8 px-2 underline underline-offset-4 hover:text-ink">
            Don&apos;t log
          </button>
        </span>
      ) : (
        <span className="min-h-8 px-2 text-xs leading-8 text-faint">Optional</span>
      )}
    </div>
  );
}

/** Optional incline and speed (Incline Treadmill Walk). Unset shows "–"; the first tap starts at 10% / 5 km/h. */
function TreadmillFields({
  state,
  disabled,
  dispatch,
  onError,
}: {
  state: DrawerState;
  disabled: boolean;
  dispatch: (a: DrawerAction) => void;
  onError: (m: string | null) => void;
}) {
  const incline = state.inclinePct ?? null;
  const speed = state.speedKmh ?? null;
  const fields = [
    {
      key: "incline",
      title: "Incline %",
      value: incline,
      fallback: GYM_DEFAULT_INCLINE,
      dec: () => dispatch({ type: "incline", delta: -1 }),
      inc: () => dispatch({ type: "incline", delta: 1 }),
      decOff: incline === null || incline <= 0,
      incOff: incline !== null && incline >= GYM_MAX_INCLINE,
      set: (v: number | null) => dispatch({ type: "setIncline", value: v }),
    },
    {
      key: "speed",
      title: "Speed km/h",
      value: speed,
      fallback: GYM_DEFAULT_SPEED,
      dec: () => dispatch({ type: "speed", delta: -1 }),
      inc: () => dispatch({ type: "speed", delta: 1 }),
      decOff: speed === null || speed <= GYM_MIN_SPEED,
      incOff: speed !== null && speed >= GYM_MAX_SPEED,
      set: (v: number | null) => dispatch({ type: "setSpeed", value: v }),
    },
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-2">
      {fields.map((f) => (
        <div key={f.key} className="flex flex-col items-center gap-1 rounded-md border border-line py-2">
          <span className="eyebrow">{f.title}</span>
          <Stepper label={f.title} onDec={f.dec} onInc={f.inc} decDisabled={disabled || f.decOff} incDisabled={disabled || f.incOff}>
            <NumberField
              value={f.value ?? f.fallback}
              display={f.value === null ? "–" : nf.format(f.value)}
              field={f.key}
              label={f.title}
              widthClass="w-12"
              unset={f.value === null}
              disabled={disabled}
              onCommit={(v) => f.set(v)}
              onError={onError}
            />
          </Stepper>
          {f.value !== null && !disabled ? (
            <button type="button" onClick={() => f.set(null)} className="min-h-8 px-2 text-xs text-muted underline underline-offset-4 hover:text-ink">
              Don&apos;t log
            </button>
          ) : (
            <span className="min-h-8 px-2 text-xs leading-8 text-faint">Optional</span>
          )}
        </div>
      ))}
    </div>
  );
}
