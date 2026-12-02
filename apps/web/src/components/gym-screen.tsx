"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, RotateCcw, X } from "lucide-react";
import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_REGION_LABELS,
  dayMuscleLoad,
  initDrawer,
  workedRegions,
  exercisesForRegion,
  filterExercises,
  hasMuscleLoad,
  type GymExerciseView,
  type GymSaveResult,
  type GymView,
  type MuscleGroup,
  type MuscleRegion,
} from "@calci/shared";
import { browserStorage, listDraftExerciseIds, loadDraft, pruneDrafts, saveDraft, subscribeDrafts } from "@/lib/gym-draft";
import { pickRepeatSession, recentChips } from "@/lib/gym-recent";
import { hasDayChanged } from "@/lib/rollover";
import { CustomExerciseSheet } from "./custom-exercise-form";
import { ExerciseList } from "./exercise-list";
import { ExerciseSearch } from "./exercise-search";
import { GymDrawer } from "./gym-drawer";
import { chipClass, noticeWarnClass, secondaryButtonClass } from "./form-bits";
import { MuscleHeatmap } from "./muscle-heatmap";
import { MusclePills } from "./muscle-pills";
import { ShareButton } from "./share-button";
import { Toast } from "./toast";
import { prToast, repeatLabel } from "@/lib/plain";
import { emitSaved } from "@/lib/saved-event";

const CHECK_EVERY_MS = 60_000;
const noSubscribe = () => () => {};

/** The muscle map's open/closed choice, remembered on this device for the day it was made. */
const MAP_PREFIX = "sf:musclemap:v1:";
const MAP_EVENT = "sf:musclemap-change";
function subscribeMap(onChange: () => void) {
  window.addEventListener(MAP_EVENT, onChange);
  return () => window.removeEventListener(MAP_EVENT, onChange);
}
function readMap(date: string): string {
  try {
    return window.localStorage.getItem(MAP_PREFIX + date) ?? "";
  } catch {
    return "";
  }
}
function writeMap(date: string, open: boolean) {
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(MAP_PREFIX) && k !== MAP_PREFIX + date) window.localStorage.removeItem(k);
    }
    window.localStorage.setItem(MAP_PREFIX + date, open ? "open" : "closed");
  } catch {
    // private mode: the choice just isn't remembered
  }
  window.dispatchEvent(new Event(MAP_EVENT));
}

/** "Mon 30" */
const shortDay = (d: string) => {
  const at = new Date(`${d}T00:00:00Z`);
  return `${new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(at)} ${at.getUTCDate()}`;
};

/**
 * Gym tab (feature 006): mode tabs + today's stats, the muscle map, Repeat / Recent (today only), search + muscle tabs
 * + list, a drawer per exercise, own-exercise sheet.
 */
export function GymScreen({
  initialView,
  username,
  openId: initialOpenId,
  tabs,
}: {
  initialView: GymView;
  username: string;
  openId: string | null;
  /** The Gym | Activities switch, rendered on the same row as today's stats. */
  tabs?: ReactNode;
}) {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [seen, setSeen] = useState(initialView);
  const [group, setGroup] = useState<MuscleGroup>(() => {
    const target = initialView.exercises.find((e) => e.exerciseId === initialOpenId);
    return target?.group ?? "chest";
  });
  const [query, setQuery] = useState("");
  // Feature 018: "Show exercises" from the muscle heatmap; cleared by a pill, a search or another day.
  const [region, setRegion] = useState<MuscleRegion | null>(null);
  // `?open=<id>` (from the Activities tab) opens that drawer; it renders only after hydration (drafts are browser-only).
  const [openId, setOpenId] = useState<string | null>(() =>
    initialOpenId && initialView.exercises.some((e) => e.exerciseId === initialOpenId) ? initialOpenId : null,
  );
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [sheet, setSheet] = useState<{ editing: GymExerciseView | null } | null>(null);

  // A refresh or navigation delivered a new server view: adopt it.
  if (seen !== initialView) {
    // Saves also deliver a new view (router.refresh); only a different day drops the muscle filter.
    if (initialView.date !== seen.date) setRegion(null);
    setSeen(initialView);
    setView(initialView);
  }

  const { date, today, timezone, editable } = view;

  // Drafts live in this browser only (FR-023): drop ones whose day is locked, and watch the rest for badges.
  useEffect(() => pruneDrafts(browserStorage(), today), [today]);
  const draftIds = useSyncExternalStore(
    subscribeDrafts,
    () => listDraftExerciseIds(browserStorage(), username, date).sort().join("|"),
    () => "",
  );
  const drafts = useMemo<ReadonlySet<string>>(() => new Set(draftIds ? draftIds.split("|") : []), [draftIds]);

  // Follow local midnight like the Activities tab; an open drawer keeps saving to its own date.
  useEffect(() => {
    const check = () => {
      if (openId === null && hasDayChanged(new Date(), timezone, today)) router.replace("/workouts/gym");
    };
    const id = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, timezone, today, openId]);

  // Feature 016: a workout day (a completed set or any cardio) can be shared.
  const trained = view.exercises.some((e) => e.entry && (e.entry.exerciseKind === "cardio" || (e.entry.sets ?? []).some((s) => s.completed)));
  // Logged-on-this-day exercises first, then the rest in their usual order (stable sort).
  const shown = useMemo(() => {
    const list = region ? exercisesForRegion(view.exercises, region) : filterExercises(view.exercises, group, query);
    return [...list].sort((a, b) => Number(b.entry !== null) - Number(a.entry !== null));
  }, [view.exercises, group, query, region]);
  const muscleLoad = useMemo(() => dayMuscleLoad(view.exercises.flatMap((e) => (e.entry ? [e.entry] : []))), [view.exercises]);
  const showMap = hasMuscleLoad(muscleLoad);
  // Hidden until a set is logged, then a chip row; the figures open only on request, remembered for that day.
  const mapChoice = useSyncExternalStore(subscribeMap, () => readMap(date), () => "");
  const mapOpen = mapChoice === "open";

  const isToday = date === today;
  const recent = useMemo(() => (isToday ? recentChips(view.exercises, date) : []), [isToday, view.exercises, date]);
  const loggedToday = view.exercises.some((e) => e.entry !== null);
  const repeat = useMemo(
    () => (isToday && editable && !loggedToday ? pickRepeatSession(view.exercises, today) : null),
    [isToday, editable, loggedToday, view.exercises, today],
  );
  const repeatPending = repeat !== null && repeat.exercises.every((e) => drafts.has(e.exerciseId));

  /** Pre-fills last session's sets as unticked drafts (browser only): nothing counts until a set is ticked and saved. */
  const onRepeat = () => {
    if (!repeat) return;
    const storage = browserStorage();
    const now = new Date().toISOString();
    for (const e of repeat.exercises) {
      if (loadDraft(storage, username, date, e.exerciseId)) continue;
      const state = initDrawer({
        exercise: { kind: e.kind, rateMinutes: e.rateMinutes, rateCalories: e.rateCalories, treadmill: e.treadmill, bodyWeightKg: view.bodyWeightKg },
        last: e.last,
      });
      saveDraft(storage, username, date, e.exerciseId, { ...state, dirty: true }, null, now);
    }
    setGroup(repeat.group);
    setQuery("");
    setRegion(null);
  };
  const open = hydrated && openId ? (view.exercises.find((e) => e.exerciseId === openId) ?? null) : null;

  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const onSaved = useCallback(
    (r: GymSaveResult) => {
      // Feature 019: the after-save toast leads with the server's PR count (a held big jump isn't counted).
      if (r.entry) setToast(prToast({ prs: r.prs, volumeKg: r.entry.volumeKg, streakDays: r.streakDays, raidKg: r.raidKg }) || null);
      emitSaved({ raidKg: r.raidKg }); // feature 023: "+x kg" on the squad strip's raid bar
      // Keep every `last`; replace this exercise's entry and the day totals with server truth (SC-006).
      setView((v) => ({
        ...v,
        editable: r.editable,
        summary: r.summary,
        exercises: v.exercises.map((e) => (e.exerciseId === r.exerciseId ? { ...e, entry: r.entry } : e)),
      }));
      router.refresh(); // week strip and streak are rendered on the server
    },
    [router],
  );

  const onExerciseSaved = (ex: GymExerciseView) => {
    setView((v) => {
      const exists = v.exercises.some((e) => e.exerciseId === ex.exerciseId);
      const exercises = exists
        ? v.exercises.map((e) => (e.exerciseId === ex.exerciseId ? { ...e, name: ex.name, group: ex.group } : e))
        : [...v.exercises, ex];
      return { ...v, exercises };
    });
    setQuery("");
    setGroup(ex.group);
    setRegion(null);
  };

  const onExerciseRemoved = (id: string) => {
    // Keep it on a day it was logged (its entry stays); otherwise it disappears from the list.
    setView((v) => ({ ...v, exercises: v.exercises.filter((e) => e.exerciseId !== id || e.entry !== null) }));
  };

  return (
    <div className="flex flex-col gap-4 overflow-x-clip">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {tabs}
          <p className="ml-auto min-w-0 truncate text-xs text-muted">
            {isToday ? "Today" : "This day"} <span className="font-semibold text-ink">{view.summary.totalMinutes}m</span> ·{" "}
            <span className="font-semibold text-ink">{view.summary.totalCalories}</span> kcal
          </p>
          {trained ? <ShareButton key={date} date={date} iconOnly className="-mr-3" /> : null}
        </div>

        {showMap ? (
          <div className="flex items-center">
            <ul aria-label="Muscles worked" className="no-scrollbar fade-right -ml-1.5 flex min-w-0 flex-1 items-center overflow-x-auto text-sm text-ink-2">
              {workedRegions(muscleLoad).map((r, i) => (
                <li key={r} className="flex shrink-0 items-center">
                  {i > 0 ? <span aria-hidden className="text-faint">·</span> : null}
                  <button
                    type="button"
                    onClick={() => {
                      setRegion(r);
                      setQuery("");
                    }}
                    className="min-h-11 rounded-md px-1.5 transition-colors duration-150 hover:text-ink active:bg-press active:duration-0"
                  >
                    {MUSCLE_REGION_LABELS[r]}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              aria-expanded={mapOpen}
              aria-label={mapOpen ? "Hide muscle map" : "Show muscle map"}
              onClick={() => writeMap(date, !mapOpen)}
              className="-mr-3 grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
            >
              <ChevronDown aria-hidden size={18} strokeWidth={1.75} className={mapOpen ? "rotate-180" : ""} />
            </button>
          </div>
        ) : null}
        {showMap && mapOpen ? (
          <MuscleHeatmap
            load={muscleLoad}
            onShowExercises={(r) => {
              setRegion(r);
              setQuery("");
            }}
          />
        ) : null}
      </div>

      {!editable ? (
        <p role="status" className={noticeWarnClass}>
          This day can no longer be edited
        </p>
      ) : null}

      {(repeat && !repeatPending) || recent.length > 0 ? (
        <div className="flex flex-col gap-2">
      {repeat && !repeatPending ? (
        <button type="button" onClick={onRepeat} className={`${secondaryButtonClass} justify-start border-0 bg-surface-1 text-sm hover:bg-press`}>
          <RotateCcw aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
          <span className="truncate">{repeatLabel(MUSCLE_GROUP_LABELS[repeat.group], shortDay(repeat.date), repeat.exercises.length)}</span>
        </button>
      ) : null}

      {recent.length > 0 ? (
        <section aria-label="Recent" className="flex flex-col gap-0.5">
          <h2 className="eyebrow">Recent</h2>
          <ul className="no-scrollbar fade-right -mx-4 flex gap-2 overflow-x-auto px-4">
            {recent.map((c) => (
              <li key={c.exerciseId} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setOpenId(c.exerciseId)}
                  className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface-1 px-3.5 text-sm text-ink transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
                >
                  <span className="max-w-40 truncate font-medium">{c.name}</span>
                  {c.detail ? <span className="text-muted tabular-nums">· {c.detail}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
        </div>
      ) : null}

      <div className="sticky top-0 z-10 -mx-4 flex flex-col bg-paper px-4">
        <ExerciseSearch
          value={query}
          onChange={(q) => {
            setQuery(q);
            setRegion(null);
          }}
        />
        <MusclePills
          value={group}
          dimmed={query.trim() !== "" || region !== null}
          onChange={(g) => {
            setGroup(g);
            setQuery("");
            setRegion(null);
          }}
        />
        {region ? (
          <div className="py-2">
            <button type="button" aria-label={`Clear ${MUSCLE_REGION_LABELS[region]} filter`} className={chipClass(true)} onClick={() => setRegion(null)}>
              {MUSCLE_REGION_LABELS[region]}
              <X size={16} strokeWidth={1.75} aria-hidden className="ml-1.5" />
            </button>
          </div>
        ) : null}
      </div>

      <ExerciseList
        exercises={shown}
        drafts={drafts}
        showGroup={query.trim() !== "" || region !== null}
        canAdd={editable}
        onOpen={setOpenId}
        onEdit={(id) => setSheet({ editing: view.exercises.find((e) => e.exerciseId === id) ?? null })}
        onAddCustom={() => setSheet({ editing: null })}
      />

      {open ? (
        <GymDrawer
          key={`${date}:${open.exerciseId}`}
          exercise={open}
          date={date}
          editable={editable}
          username={username}
          bodyWeightKg={view.bodyWeightKg}
          onClose={() => setOpenId(null)}
          onSaved={onSaved}
        />
      ) : null}

      <Toast message={toast} onDone={clearToast} />

      {sheet ? (
        <CustomExerciseSheet
          editing={sheet.editing}
          defaultGroup={group}
          onClose={() => setSheet(null)}
          onSaved={onExerciseSaved}
          onRemoved={onExerciseRemoved}
        />
      ) : null}
    </div>
  );
}
