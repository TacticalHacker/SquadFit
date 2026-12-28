"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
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
  formatSetShort,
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
  type PrBests,
  type PrPreview,
  type UntickedChoice,
} from "@calci/shared";
import { prHaptic } from "@/lib/haptics";
import { EQUIPMENT_COPY, EQUIPMENT_UNIT, LOGGER_COPY, LOGGER_MENU_COPY, OFFLINE_COPY, PAST_COPY, REST_COPY, SYNC_COPY, TICK_COPY, UNTICKED_COPY, kg, prAnnounce, restClock, untickedTitle } from "@/lib/plain";
import { REST_CHOICES, loadRest, restLeft, saveRest, type RestSeconds } from "@/lib/rest-timer";
import { useGymSync } from "@/lib/gym-sync";
import { send } from "@/lib/send";
import { browserStorage, clearDraft, loadDraft, saveDraft } from "@/lib/gym-draft";
import { answerPastLogs, removeGymEntry, saveGymEntry } from "@/server/actions/gym";
import { confirmJump } from "@/server/actions/squad";
import { AlertTriangle, Check, Ellipsis, Minus, Plus, Star, Timer } from "lucide-react";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, chipClass, dangerLinkClass, iconButtonClass, noticeErrorClass, noticeWarnClass, secondaryButtonClass } from "./form-bits";
import { InfoTip } from "./info-tip";
import { PrSummaryLine } from "./pr-badge";
import { NumberField, Stepper } from "./stepper";

const DRAFT_DEBOUNCE_MS = 300;
/** Feature 036: the weight chips under the set in focus. */
const WEIGHT_STEPS = [-2.5, 2.5, 5, 10] as const;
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

/** Feature 045: the logger's big footer buttons (Log set N of M, Back to set N, Finish exercise) in the condensed face. */
/** Feature 045: the logger's main buttons read like the mockup's (condensed capitals, 30 px). */
const bigButtonText = "font-display text-[1.875rem] font-extrabold uppercase tracking-wide";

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

  // Feature 033: the set shown large. The next set to do, unless one was tapped to change it; ticking it moves on.
  const [picked, setPicked] = useState<number | null>(null);
  const rows = state.mode === "strength" && !locked ? state.rows : state.rows.slice(0, 0);
  const nextOpen = rows.findIndex((r) => !r.completed);
  const focused = picked !== null && picked < rows.length ? picked : nextOpen;
  const focusedRow = focused >= 0 ? rows[focused] : undefined;
  // Feature 036: logging a set starts the rest timer when another set is still to do; unticking stops it.
  const [restFor, setRestFor] = useState<RestSeconds>(() => loadRest(browserStorage()));
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [lastLogged, setLastLogged] = useState<number | null>(null);
  // Feature 045: logging the PR set plays the chalk burst once on it; `n` replays it for the next PR set.
  const [burst, setBurst] = useState<{ index: number; n: number } | null>(null);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (burstTimer.current) clearTimeout(burstTimer.current);
  }, []);
  const tick = (index: number) => {
    const logging = rows[index] !== undefined && !rows[index]!.completed;
    const othersOpen = rows.some((r, i) => i !== index && !r.completed);
    if (logging && pr?.setIndex === index) {
      setBurst((b) => ({ index, n: (b?.n ?? 0) + 1 }));
      // Cleared after it has played, so the line doesn't replay it when it comes back from focus.
      if (burstTimer.current) clearTimeout(burstTimer.current);
      burstTimer.current = setTimeout(() => setBurst(null), 900);
    }
    dispatch({ type: "toggleDone", index });
    if (index === focused) setPicked(null);
    setRestEnd(logging && othersOpen && restFor > 0 ? Date.now() + restFor * 1000 : null);
    setLastLogged(logging ? index + 1 : null);
  };
  const chooseRest = (seconds: RestSeconds) => {
    setRestFor(seconds);
    saveRest(browserStorage(), seconds);
    if (seconds === 0) setRestEnd(null);
  };
  // Feature 036: removes and the rest setting live behind ••• in the header.
  const [menuOpen, setMenuOpen] = useState(false);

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

  const canRemoveSet = state.mode === "strength" && state.rows.length > 1 && !state.rows[state.rows.length - 1]!.completed;
  const totals = drawerTotals(state, { ...exercise, bodyWeightKg });
  const savedElsewhere =
    hasDraft && exercise.entry !== null && initialDraft !== null && initialDraft.baseUpdatedAt !== exercise.entry.updatedAt;
  const lastTop = exercise.last?.top;
  const variant = variantOf(state);
  const baseline = state.mode === "strength" && variant !== null && exercise.bests != null && variantBests(exercise.bests, variant)?.sessions === 0;

  // Feature 045 (mockup): the header names the exercise in big condensed capitals, with where you are under it.
  const subtitle =
    strength && !locked && rows.length > 0
      ? nextOpen >= 0
        ? LOGGER_COPY.setOf(nextOpen + 1, rows.length, MUSCLE_GROUP_LABELS[exercise.group])
        : TICK_COPY.allDone(rows.length)
      : MUSCLE_GROUP_LABELS[exercise.group];
  const header = (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-display text-[1.875rem] leading-8 font-extrabold uppercase">{exercise.name}</h2>
        <p className="truncate text-[0.8125rem] text-muted">
          {subtitle}
          {exercise.kind === "cardio" && exercise.last ? (
            <span className="ml-2">
              Last: {exercise.last.minutes} min
              {exercise.last.inclinePct != null ? ` · ${nf.format(exercise.last.inclinePct)}%` : ""}
              {exercise.last.speedKmh != null ? ` · ${nf.format(exercise.last.speedKmh)} km/h` : ""}
              {exercise.last.distanceKm != null ? ` · ${km.format(exercise.last.distanceKm)} km` : ""}
            </span>
          ) : null}
          {exercise.kind !== "cardio" && locked && lastTop ? <span className="ml-2">{formatLast(lastTop)}</span> : null}
        </p>
      </div>
      {/* Feature 036: ••• holds the removes and the rest timer; ✕ closes the same way Done did (ticks are saved).
          Feature 045: a gap between the two, since their filled boxes ran into one block in the chalk look. */}
      {strength && !locked ? (
        <span className="flex shrink-0 items-center gap-2">
          <button type="button" aria-label={LOGGER_MENU_COPY.open} aria-haspopup="dialog" onClick={() => setMenuOpen(true)} className={iconButtonClass}>
            <Ellipsis aria-hidden size={20} strokeWidth={1.75} />
          </button>
          <SheetClose label={SYNC_COPY.done} />
        </span>
      ) : (
        <SheetClose />
      )}
    </div>
  );

  const totalsLine = (
    <>
      {totals.volumeKg !== null ? (
        <>
          <span className="font-semibold text-accent">{nf.format(totals.volumeKg)} kg</span> volume ·{" "}
        </>
      ) : null}
      ~{totals.minutes} min · ~{totals.calories} kcal
    </>
  );
  const announce = (
    <p className="sr-only" aria-live="polite">
      {/* A polite region reads only changes, so a PR is announced once and a restored draft isn't. */}
      {pr ? prAnnounce(pr) : lastLogged !== null ? TICK_COPY.announce(lastLogged) : ""}
    </p>
  );
  const removeButton = exercise.entry ? (
    <button type="button" onClick={remove} disabled={pending} className={`touch-manipulation ${dangerLinkClass}`}>
      {confirmRemove ? "Tap again to remove from this day" : "Remove from this day"}
    </button>
  ) : null;

  // Feature 034: strength's footer is one slim line (totals or the PR, and the save status) over the Tick button, so
  // the set in focus fits on screen with Safari's toolbar showing. Done is in the header; Remove is under the sets.
  const footer =
    strength && !locked ? (
      <div className="flex flex-col gap-2">
        <div className="flex min-h-5 items-center gap-2">
          <PrSummaryLine compact preview={pr} logged={pr !== null && rows[pr.setIndex]?.completed === true} baseline={baseline} volumeKg={totals.volumeKg}>
            {totalsLine}
          </PrSummaryLine>
          <span aria-live="polite" className={`shrink-0 text-xs ${unsent ? "font-medium text-warning" : "text-muted"}`}>
            {sync.status === "saving" ? SYNC_COPY.saving : sync.status === "saved" ? SYNC_COPY.saved : unsent ? SYNC_COPY.notSent : ""}
          </span>
        </div>
        {announce}
        {restEnd !== null ? (
          <RestPill
            key={restEnd}
            endsAt={restEnd}
            next={nextOpen >= 0 ? nextOpen + 1 : null}
            onAdd={() => setRestEnd((e) => (e === null ? null : Math.max(e, Date.now()) + 30_000))}
            onSkip={() => setRestEnd(null)}
          />
        ) : null}
        {focusedRow && !focusedRow.completed ? (
          // Feature 033: the set in focus is logged here, where the thumb rests. Feature 037: logging it ticks it
          // (it turns into a chalk "Logged" line) and the next set comes into focus. Feature 045: lime, because it is
          // the one thing to tap, in the condensed face.
          <button
            type="button"
            onClick={() => tick(focused)}
            className={`${bigButtonText} flex min-h-19 w-full touch-manipulation items-center justify-center gap-2.5 rounded-card bg-accent-fill px-4 text-on-accent-fill transition-colors duration-150 active:bg-accent-fill-hover active:duration-0`}
          >
            <Check aria-hidden size={28} strokeWidth={2.75} />
            {TICK_COPY.button(focused + 1, rows.length)}
          </button>
        ) : focusedRow && nextOpen >= 0 ? (
          // Feature 037: a done set opened to change it (its edits save on their own); this goes back to the next one.
          <button type="button" onClick={() => setPicked(null)} className={`min-h-19 w-full touch-manipulation rounded-card ${secondaryButtonClass} ${bigButtonText}`}>
            {TICK_COPY.back(nextOpen + 1)}
          </button>
        ) : (
          // Feature 037: every set is logged; the one way out is a clear finish.
          <>
            {rows.length > 0 && nextOpen < 0 ? (
              <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-success">
                <Check aria-hidden size={16} strokeWidth={2.25} />
                {TICK_COPY.allDone(rows.length)}
              </p>
            ) : null}
            <button type="button" onClick={save} disabled={pending} className={`min-h-19 w-full touch-manipulation rounded-card ${buttonClass} ${bigButtonText}`}>
              {TICK_COPY.finish}
            </button>
          </>
        )}
        {/* Feature 045 (mockup): say once, under the button, that logging starts the rest timer. */}
        {focusedRow && !focusedRow.completed && restFor > 0 && restEnd === null && rows.some((r, i) => i !== focused && !r.completed) ? (
          <p className="text-center text-xs text-muted">{REST_COPY.note(restFor)}</p>
        ) : null}
      </div>
    ) : (
      <div className="flex flex-col gap-2">
        <PrSummaryLine preview={pr} baseline={baseline} volumeKg={totals.volumeKg}>
          {totalsLine}
        </PrSummaryLine>
        {announce}
        {locked ? (
          <p className={`text-center ${noticeWarnClass}`}>This day can no longer be edited</p>
        ) : (
          <>
            <button type="button" onClick={save} disabled={pending} className={`min-h-12 w-full touch-manipulation text-base ${buttonClass}`}>
              {pending ? "Saving…" : exercise.entry ? "Save changes" : "Save"}
            </button>
            {removeButton}
          </>
        )}
      </div>
    );

  return (
    <>
    <BottomSheet tall={strength} open onClose={close} onBeforeClose={beforeClose} label={`${exercise.name} sets`} header={header} footer={footer}>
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
          <StrengthBody
            state={state}
            options={exercise.equipmentOptions ?? []}
            disabled={locked}
            dispatch={dispatch}
            onError={setError}
            prSet={pr?.setIndex ?? null}
            burst={burst}
            focused={focused}
            nextOpen={nextOpen}
            onFocus={setPicked}
            onTick={tick}
            lastSets={exercise.last?.sets ?? null}
            lastTop={lastTop ?? null}
            bests={variant !== null && exercise.bests != null ? variantBests(exercise.bests, variant) : null}
          />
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
    {strength && !locked ? (
      <BottomSheet
        open={menuOpen}
        onClose={() => {
          setMenuOpen(false);
          setConfirmRemove(false);
        }}
        label={`${exercise.name} ${LOGGER_MENU_COPY.title}`}
        header={
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 truncate text-base font-semibold">{exercise.name}</h2>
            <SheetClose />
          </div>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <section aria-label={REST_COPY.setting} className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">{REST_COPY.setting}</p>
            <div role="group" aria-label={REST_COPY.setting} className="flex flex-wrap gap-2">
              {REST_CHOICES.map((sec) => (
                <button key={sec} type="button" aria-pressed={sec === restFor} onClick={() => chooseRest(sec)} className={chipClass(sec === restFor, true)}>
                  {sec === 0 ? REST_COPY.off : restClock(sec)}
                </button>
              ))}
            </div>
          </section>
          {canRemoveSet || exercise.entry ? (
            <div className="flex flex-col items-start gap-1 border-t border-line pt-3">
              {canRemoveSet ? (
                // Only an unticked last set: a done set is never dropped by accident.
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: "removeSet" });
                    setMenuOpen(false);
                  }}
                  className="flex min-h-11 touch-manipulation items-center gap-2 rounded-md text-base text-ink transition-colors duration-150 active:bg-press active:duration-0"
                >
                  <Minus aria-hidden size={18} strokeWidth={1.75} />
                  {LOGGER_MENU_COPY.removeSet(state.rows.length)}
                </button>
              ) : null}
              {exercise.entry ? (
                <button type="button" onClick={remove} disabled={pending} className={`touch-manipulation ${dangerLinkClass}`}>
                  {confirmRemove ? LOGGER_MENU_COPY.confirmDay : LOGGER_MENU_COPY.removeDay}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </BottomSheet>
    ) : null}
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
  burst,
  focused,
  nextOpen,
  onFocus,
  onTick,
  lastSets,
  lastTop,
  bests,
}: {
  state: DrawerState;
  /** Feature 029: the chips this exercise offers. */
  options: NonNullable<GymExerciseView["equipmentOptions"]>;
  disabled: boolean;
  dispatch: (a: DrawerAction) => void;
  onError: (m: string | null) => void;
  /** Feature 019: the set behind the PR badge (★ on its line). */
  prSet: number | null;
  /** Feature 045: the set that was just logged as a PR, for the chalk burst (`n` replays it). */
  burst: { index: number; n: number } | null;
  /** Feature 033: the set shown large (-1: none, e.g. every set ticked or a locked day). */
  focused: number;
  /** The first set not ticked yet (-1: none). */
  nextOpen: number;
  onFocus: (index: number) => void;
  onTick: (index: number) => void;
  /** Feature 036: last session's sets; the set in focus shows its own one in the Last time tile. */
  lastSets: NonNullable<GymExerciseView["last"]>["sets"];
  /** Last session's top set, when there's no matching set. */
  lastTop: NonNullable<GymExerciseView["last"]>["top"] | null;
  /** Feature 019: the bests of the chosen equipment, for the Best tile (null: unknown or never logged). */
  bests: PrBests | null;
}) {
  const chip = state.equipment;
  const copy = chip ? EQUIPMENT_COPY[chip] : null;
  const row = focused >= 0 ? state.rows[focused] : undefined;
  // Feature 034: after a tick the next set comes into focus; bring its cards back into view (only as far as needed).
  const focusedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    focusedRef.current?.scrollIntoView?.({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [focused]);
  const last = (focused >= 0 ? lastSets?.[focused] : undefined) ?? lastTop ?? null;
  const best = bests?.bestWeight ?? null;
  const unit = chip ? EQUIPMENT_UNIT[chip] : "kg";
  return (
    <>
      {/* Feature 045 (mockup): what to beat, side by side. Best is ember, the PR colour. */}
      {last || best ? (
        <div className="grid grid-cols-2 gap-2 text-[0.8125rem]">
          <p className="min-w-0 truncate rounded-lg bg-surface px-3 py-2.5">
            <span className="text-muted">{LOGGER_COPY.lastTime} </span>
            <b className="font-semibold">{last ? formatSetShort(last) : "–"}</b>
          </p>
          <p className="min-w-0 truncate rounded-lg bg-ember-soft px-3 py-2.5 text-ember">
            {LOGGER_COPY.best} <b className="font-semibold">{best ? formatSetShort({ ...best, equipment: chip ?? undefined, oneArm: state.oneArm ?? undefined }) : "–"}</b>
          </p>
        </div>
      ) : null}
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
          {/* Feature 034: what the kg means sits behind this tip; the weight card's label has the short unit. */}
          {copy ? <span className="-my-1 -mr-2"><InfoTip title={copy.header} text={copy.tip} /></span> : null}
        </div>
      ) : null}
      {row ? (
        // Feature 045 (mockup): the set in focus is two big cards, weight then reps. Its line above keeps the
        // tick box (log it in place, or untick a logged set that was opened to fix it).
        <div ref={focusedRef} className="flex flex-col gap-2">
          <div className="-my-1 -mr-1.5 flex items-center gap-2">
            <p className="eyebrow min-w-0 flex-1 text-accent">
              Set {focused + 1}
              {row.completed ? " · done" : focused === nextOpen ? " · up next" : ""}
            </p>
            {prSet === focused ? (
              <span className="fade-in inline-flex items-center gap-1 rounded-full bg-ember-soft px-2 py-0.5 text-xs font-semibold text-ember">
                <Star aria-hidden size={12} strokeWidth={1.75} className="fill-ember-fill" />
                New best
              </span>
            ) : null}
            <span className="relative shrink-0">
              <TickBox n={focused + 1} done={row.completed} current disabled={disabled} onToggle={() => onTick(focused)} />
              {burst?.index === focused ? <ChalkBurst key={burst.n} /> : null}
            </span>
          </div>
          <BigCard label={LOGGER_COPY.weightLabel(unit)}>
            <Stepper
              size="xl"
              label={`set ${focused + 1} weight`}
              onDec={() => dispatch({ type: "weight", index: focused, delta: -1 })}
              onInc={() => dispatch({ type: "weight", index: focused, delta: 1 })}
              decDisabled={disabled || row.weightKg <= 0}
              incDisabled={disabled || row.weightKg >= GYM_MAX_WEIGHT}
            >
              <NumberField
                huge
                value={row.weightKg}
                display={row.equipment ? String(row.weightKg) : formatWeight(row.weightKg)}
                field="weight"
                label={`Set ${focused + 1} weight in kg`}
                widthClass="min-w-0 flex-1"
                disabled={disabled}
                onCommit={(value) => dispatch({ type: "setWeight", index: focused, value })}
                onError={onError}
              />
            </Stepper>
            {/* Feature 036: one tap for the usual plate jumps (same fill-down as typing). */}
            <div role="group" aria-label={`Set ${focused + 1} weight steps`} className="flex justify-center gap-2 pt-1">
              {WEIGHT_STEPS.map((d) => {
                const next = Math.round((row.weightKg + d) * 100) / 100;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={disabled || next < 0 || next > GYM_MAX_WEIGHT}
                    aria-label={`${d < 0 ? "Take" : "Add"} ${Math.abs(d)} kg ${d < 0 ? "from" : "to"} set ${focused + 1}`}
                    onClick={() => dispatch({ type: "setWeight", index: focused, value: next })}
                    className="num h-11 min-w-16 flex-1 touch-manipulation rounded-full bg-surface-2 px-3 text-lg text-ink transition-colors duration-150 active:bg-press active:duration-0 disabled:opacity-40"
                  >
                    {d < 0 ? `−${Math.abs(d)}` : `+${d}`}
                  </button>
                );
              })}
            </div>
          </BigCard>
          <BigCard label={LOGGER_COPY.repsLabel(state.oneArm === true)}>
            <Stepper
              size="xl"
              label={`set ${focused + 1} reps`}
              onDec={() => dispatch({ type: "reps", index: focused, delta: -1 })}
              onInc={() => dispatch({ type: "reps", index: focused, delta: 1 })}
              decDisabled={disabled || row.reps <= 1}
              incDisabled={disabled || row.reps >= GYM_MAX_REPS}
            >
              <NumberField
                huge
                value={row.reps}
                display={String(row.reps)}
                field="reps"
                label={`Set ${focused + 1} reps`}
                widthClass="min-w-0 flex-1"
                disabled={disabled}
                onCommit={(value) => dispatch({ type: "setReps", index: focused, value })}
                onError={onError}
              />
            </Stepper>
          </BigCard>
        </div>
      ) : null}
      {/*
        Feature 045 (mockup): every other set is a small tile, two to a row: "#1 70 × 8 ✓". Logged tiles carry the
        tick; sets still to do have none (dashed when the app filled them in). Tap a tile to bring it into focus.
      */}
      <ol aria-label={LOGGER_COPY.sets} className="grid grid-cols-2 gap-1.5">
        {state.rows.map((r, i) => {
          if (i === focused) return null;
          const n = i + 1;
          const weight = r.equipment ? String(r.weightKg) : formatWeight(r.weightKg);
          // A ticked set keeps its own equipment when the chip changes: say which it was.
          const other = r.equipment && (r.equipment !== chip || Boolean(r.oneArm) !== Boolean(state.oneArm)) ? variantLabel(r) : null;
          const tone = r.completed ? "bg-surface" : r.touched === false ? "border border-dashed border-line-strong" : "border border-line";
          return (
            <li key={i} className="relative min-w-0">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onFocus(i)}
                aria-label={`Set ${n}: ${weight}${weight === "BW" ? "" : " kg"} × ${r.reps}${r.completed ? ", logged" : ""}${other ? `, ${other}` : ""}. Tap to change`}
                className={`flex h-11 w-full touch-manipulation items-center gap-2 rounded-md px-2.5 text-left text-sm transition-colors duration-150 active:bg-press active:duration-0 disabled:active:bg-transparent ${tone}`}
              >
                <span className="shrink-0 font-semibold text-muted">#{n}</span>
                <span className={`num min-w-0 flex-1 truncate text-lg ${r.completed ? "text-ink" : "text-ink-2"}`}>
                  {weight} × {r.reps}
                </span>
                {prSet === i ? (
                  <span className="fade-in shrink-0 rounded-sm bg-ember-fill px-1.5 py-0.5 text-[0.6875rem] font-extrabold tracking-wider text-on-ember-fill">PR</span>
                ) : null}
                {r.completed ? (
                  <Check aria-hidden size={16} strokeWidth={2.5} className="shrink-0 text-success" />
                ) : i === nextOpen ? (
                  <span className="shrink-0 text-xs font-medium text-accent">{TICK_COPY.upNext}</span>
                ) : null}
              </button>
              {burst?.index === i ? (
                <span aria-hidden className="pointer-events-none absolute top-0 right-0 bottom-0 w-10">
                  <ChalkBurst key={burst.n} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      {!disabled && state.rows.length < GYM_MAX_SETS ? (
        // The next set where the thumb already is; it copies the last set.
        <button
          type="button"
          onClick={() => dispatch({ type: "addSet" })}
          className="-mt-1 flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-md text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
        >
          <Plus aria-hidden size={16} strokeWidth={1.75} />
          Add set
        </button>
      ) : null}
    </>
  );
}

/** Feature 045 (mockup): one of the set logger's big cards, a centred capital label over its stepper. */
function BigCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-1.5 rounded-card bg-surface p-3.5">
      <p className="text-center text-xs font-bold tracking-wider text-muted uppercase">{label}</p>
      {children}
    </section>
  );
}

/**
 * Feature 045: chalk marks that fly out of a set's box when it is logged as a PR. Decorative (the PR is announced in
 * text); hidden with reduced motion (`.chalk-burst` in globals.css). Fixed angles, so every burst looks the same.
 */
const CHALK_MARKS = [
  { a: -90, d: 30 },
  { a: -45, d: 34 },
  { a: 0, d: 30 },
  { a: 45, d: 32 },
  { a: 90, d: 28 },
  { a: 135, d: 34 },
  { a: 180, d: 30 },
  { a: -135, d: 32 },
] as const;

/** The CSS custom properties one mark's animation reads: where it flies to and how it's turned. */
function chalkMarkStyle(angleDeg: number, distancePx: number): CSSProperties {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    "--dx": `${Math.round(Math.cos(rad) * distancePx)}px`,
    "--dy": `${Math.round(Math.sin(rad) * distancePx)}px`,
    "--r": `${angleDeg}deg`,
  } as CSSProperties;
}

function ChalkBurst() {
  return (
    <span aria-hidden className="chalk-burst pointer-events-none absolute inset-0 grid place-items-center">
      {CHALK_MARKS.map((m) => (
        <span
          key={m.a}
          style={chalkMarkStyle(m.a, m.d)}
          className="col-start-1 row-start-1 h-1 w-3 rounded-full bg-ember-fill"
        />
      ))}
    </span>
  );
}

/** A set's box: empty until done, solid chalk when done (feature 033; chalk since feature 045), in a 44 px target. */
function TickBox({ n, done, current = false, disabled, onToggle }: { n: number; done: boolean; current?: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-pressed={done}
      aria-label={done ? `Set ${n} done` : TICK_COPY.tickLabel(n)}
      className="grid min-h-11 min-w-11 shrink-0 touch-manipulation place-items-center rounded-md"
    >
      <span
        aria-hidden
        className={`grid size-9 place-items-center rounded-md transition-colors duration-150 ${
          done ? "border-[1.5px] border-success bg-success text-on-success" : current ? "border-2 border-accent-fill bg-surface" : "border-[1.5px] border-line-strong bg-surface"
        }`}
      >
        {done ? <Check size={20} strokeWidth={2.25} /> : null}
      </span>
    </button>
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

/**
 * Feature 036: the rest countdown after a set is logged. It counts from a fixed end time, so it stays right after
 * the phone was locked; at zero it buzzes once (where the phone allows) and folds away.
 */
function RestPill({ endsAt, next, onAdd, onSkip }: { endsAt: number; next: number | null; onAdd: () => void; onSkip: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = restLeft(endsAt, now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left > 0) return;
    navigator.vibrate?.(200);
    onSkip();
  }, [left, onSkip]);
  return (
    <div role="timer" aria-label={`${REST_COPY.label} ${restClock(left)}`} className="flex min-h-12 items-center gap-2 rounded-lg bg-accent-soft pl-3">
      <Timer aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
      <span className="text-sm font-medium text-ink-2">{REST_COPY.label}</span>
      <span className="font-mono text-xl font-semibold text-accent tabular-nums">{restClock(left)}</span>
      {next !== null ? <span className="truncate text-xs text-muted">{REST_COPY.then(next)}</span> : null}
      <span className="ml-auto flex">
        <button type="button" aria-label={REST_COPY.addLabel} onClick={onAdd} className="min-h-11 touch-manipulation rounded-md px-3 text-sm font-semibold text-ink transition-colors duration-150 active:bg-press active:duration-0">
          {REST_COPY.add}
        </button>
        <button type="button" aria-label={REST_COPY.skipLabel} onClick={onSkip} className="min-h-11 touch-manipulation rounded-md px-3 text-sm font-semibold text-ink transition-colors duration-150 active:bg-press active:duration-0">
          {REST_COPY.skip}
        </button>
      </span>
    </div>
  );
}
