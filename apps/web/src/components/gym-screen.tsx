"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, RotateCcw, Search, X } from "lucide-react";
import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_REGION_LABELS,
  addDays,
  dayMuscleLoad,
  initDrawer,
  workedRegions,
  exercisesForRegion,
  filterExercises,
  formatSetShort,
  hasMuscleLoad,
  searchPreset,
  type GymExerciseView,
  type GymSaveResult,
  type GymView,
  type MuscleRegion,
  type Preset,
} from "@calci/shared";
import { browserStorage, listDraftExerciseIds, listUnsentExerciseIds, loadDraft, pruneDrafts, saveDraft, subscribeDrafts } from "@/lib/gym-draft";
import { pickRepeatSession } from "@/lib/gym-repeat";
import { markReviewSeen, reviewSeen, subscribeReview } from "@/lib/draft-review";
import { hasDayChanged } from "@/lib/rollover";
import { CustomExerciseSheet } from "./custom-exercise-form";
import { ExerciseList } from "./exercise-list";
import { ExerciseSearch } from "./exercise-search";
import { GymDrawer } from "./gym-drawer";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, chipClass, noticeWarnClass } from "./form-bits";
import { MuscleHeatmap } from "./muscle-heatmap";
import { MusclePills, type GymTab } from "./muscle-pills";
import { DayStats, ResumeButton, TodayCard } from "./workouts-today";
import { TodayPlan } from "@/lib/today-plan";
import { ShareButton } from "./share-button";
import { Toast } from "./toast";
import { UNTICKED_COPY, draftReviewLine, leagueToast, programToast, prToast, repeatLabel } from "@/lib/plain";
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
 * Gym tab (feature 006): mode tabs + today's stats (+ Repeat and Share icons), the muscle map, search + muscle tabs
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
  // Feature 045: the day's exercises are on the Today card above the list, so the list opens on a muscle group: the
  // one asked for, else the group of the first exercise logged that day, else chest.
  const [group, setGroup] = useState<GymTab>(() => startGroup(initialView, initialOpenId));
  const [query, setQuery] = useState("");
  // Feature 036: search folds into a round button beside the muscle tabs until it's tapped.
  const [searchOpen, setSearchOpen] = useState(false);
  // Feature 018: "Show exercises" from the muscle heatmap; cleared by a pill, a search or another day.
  const [region, setRegion] = useState<MuscleRegion | null>(null);
  // `?open=<id>` (from the Activities tab) opens that drawer; it renders only after hydration (drafts are browser-only).
  const [openId, setOpenId] = useState<string | null>(() =>
    initialOpenId && initialView.exercises.some((e) => e.exerciseId === initialOpenId) ? initialOpenId : null,
  );
  // Feature 029: opened through a search for an old name, the sheet starts on that name's equipment and arm setting.
  const [preset, setPreset] = useState<Preset | null>(null);
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [sheet, setSheet] = useState<{ editing: GymExerciseView | null } | null>(null);

  // A refresh or navigation delivered a new server view: adopt it.
  if (seen !== initialView) {
    // Saves also deliver a new view (router.refresh); only a different day drops the muscle filter.
    if (initialView.date !== seen.date) {
      setRegion(null);
      setGroup(startGroup(initialView, null));
    }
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
  // Feature 031: drafts holding sets an automatic save couldn't send ("Not sent").
  const unsentIds = useSyncExternalStore(
    subscribeDrafts,
    () => listUnsentExerciseIds(browserStorage(), username, date).sort().join("|"),
    () => "",
  );
  const unsent = useMemo<ReadonlySet<string>>(() => new Set(unsentIds ? unsentIds.split("|") : []), [unsentIds]);
  // Feature 045: the Today card reads the drafts' contents too, so it follows ticks made in the drawer.
  const draftStamp = useSyncExternalStore(
    subscribeDrafts,
    () => (draftIds ? draftIds.split("|").map((id) => loadDraft(browserStorage(), username, date, id)?.savedAt ?? "").join("|") : ""),
    () => "",
  );
  const plan = useMemo(
    () => new TodayPlan(view.exercises, drafts, unsent, (id) => loadDraft(browserStorage(), username, date, id)),
    // draftStamp: a draft's content changed without its id list changing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.exercises, drafts, unsent, username, date, draftStamp],
  );
  const resume = editable ? plan.resume() : null;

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
    const list = region
      ? exercisesForRegion(view.exercises, region)
      : group === "today" && query.trim() === ""
        ? view.exercises.filter((e) => e.entry !== null || drafts.has(e.exerciseId))
        : filterExercises(view.exercises, group === "today" ? "chest" : group, query);
    return [...list].sort((a, b) => Number(b.entry !== null) - Number(a.entry !== null));
  }, [view.exercises, group, query, region, drafts]);
  const muscleLoad = useMemo(() => dayMuscleLoad(view.exercises.flatMap((e) => (e.entry ? [e.entry] : []))), [view.exercises]);
  const showMap = hasMuscleLoad(muscleLoad);
  // Hidden until a set is logged, then a chip row; the figures open only on request, remembered for that day.
  const mapChoice = useSyncExternalStore(subscribeMap, () => readMap(date), () => "");
  const mapOpen = mapChoice === "open";

  const isToday = date === today;
  // Feature 025: draft sets left on an earlier editable day, shown once per device ("Yesterday: 3 sets not ticked").
  const review = isToday && editable ? (view.earlierDrafts[0] ?? null) : null;
  const reviewHidden = useSyncExternalStore(
    subscribeReview,
    () => (review ? reviewSeen(username, review.date) : true),
    () => true,
  );
  const loggedToday = view.exercises.some((e) => e.entry !== null);
  const repeat = useMemo(
    () => (isToday && editable && !loggedToday ? pickRepeatSession(view.exercises, today) : null),
    [isToday, editable, loggedToday, view.exercises, today],
  );
  const repeatPending = repeat !== null && repeat.exercises.every((e) => drafts.has(e.exerciseId));
  const [repeatOpen, setRepeatOpen] = useState(false);

  /** Pre-fills last session's sets as unticked drafts (browser only): nothing counts until a set is ticked and saved. */
  const onRepeat = () => {
    if (!repeat) return;
    const storage = browserStorage();
    const now = new Date().toISOString();
    for (const e of repeat.exercises) {
      if (loadDraft(storage, username, date, e.exerciseId)) continue;
      const state = initDrawer({
        exercise: { ...e, bodyWeightKg: view.bodyWeightKg },
        last: e.last,
      });
      saveDraft(storage, username, date, e.exerciseId, { ...state, dirty: true }, null, now);
    }
    setGroup(repeat.group);
    setQuery("");
    setSearchOpen(false);
    setRegion(null);
  };
  const open = hydrated && openId ? (view.exercises.find((e) => e.exerciseId === openId) ?? null) : null;
  /** Feature 045: the Today card and the resume button open an exercise as it is (no search preset). */
  const openExercise = (id: string) => {
    setPreset(null);
    setOpenId(id);
  };

  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  // Feature 031: every save as it returns updates this exercise and the day's totals; nothing else.
  const onSynced = useCallback((r: GymSaveResult) => {
    setView((v) => ({
      ...v,
      editable: r.editable,
      summary: r.summary,
      exercises: v.exercises.map((e) => (e.exerciseId === r.exerciseId ? { ...e, entry: r.entry } : e)),
    }));
  }, []);
  /** Once per closed drawer, with its saves added up (`mergeSaveResults`): one toast and one refresh. */
  const onSessionEnd = useCallback(
    (r: GymSaveResult | null) => {
      if (!r) return;
      // Feature 019: the after-save toast leads with the server's PR count (a held big jump isn't counted).
      if (r.entry) setToast(prToast({ prs: r.prs, volumeKg: r.entry.volumeKg, streakDays: r.streakDays, raidKg: r.raidKg }) || null);
      // Feature 026: points from this save win the toast ("+25 pts · you're #1"), but a PR keeps its place in front
      // ("★ 1 PR · +40 pts"); the figures are the server's.
      if (r.league && r.league.added !== 0) setToast(leagueToast(r.league, r.entry ? r.prs : 0));
      // Feature 027: the save made today count in the member's program ("Day 9 counts"), after any PR/points line.
      const program = r.program;
      if (program?.newlyCounted) setToast((t) => programToast(program.day, t));
      emitSaved({ raidKg: r.raidKg }); // feature 023: "+x kg" on the squad strip's raid bar
      router.refresh(); // week strip, streak and squad strip are rendered on the server
    },
    [router],
  );

  const onExerciseSaved = (ex: GymExerciseView) => {
    setView((v) => {
      const exists = v.exercises.some((e) => e.exerciseId === ex.exerciseId);
      const exercises = exists
        ? v.exercises.map((e) =>
            e.exerciseId === ex.exerciseId ? { ...e, name: ex.name, group: ex.group, defaultEquipment: ex.defaultEquipment, defaultOneArm: ex.defaultOneArm } : e,
          )
        : [...v.exercises, ex];
      return { ...v, exercises };
    });
    setQuery("");
    setSearchOpen(false);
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
          <span className="ml-auto" />
          {repeat && !repeatPending ? (
            <button
              type="button"
              aria-label="Repeat last session"
              onClick={() => setRepeatOpen(true)}
              className={`grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0 ${trained ? "" : "-mr-3"}`}
            >
              <RotateCcw aria-hidden size={18} strokeWidth={1.75} />
            </button>
          ) : null}
          {trained ? <ShareButton key={date} date={date} iconOnly className="-mr-3" /> : null}
        </div>

        {/* Feature 045 (Workouts mockup): the day's card, the button that carries on, and the day's figures. */}
        {plan.rows().length > 0 ? (
          <div className="flex flex-col gap-3 pt-1">
            <TodayCard plan={plan} isToday={isToday} minutes={view.summary.totalMinutes} onOpen={openExercise} />
            {resume ? <ResumeButton row={resume} onOpen={openExercise} /> : null}
            <DayStats minutes={view.summary.totalMinutes} calories={view.summary.totalCalories} sets={plan.sets()} />
          </div>
        ) : null}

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
                      setSearchOpen(false);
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
              setSearchOpen(false);
            }}
          />
        ) : null}
      </div>

      {!editable ? (
        <p role="status" className={noticeWarnClass}>
          This day can no longer be edited
        </p>
      ) : null}

      <div className="sticky top-0 z-10 -mx-4 flex flex-col bg-paper px-4">
        {searchOpen || query !== "" ? (
          <ExerciseSearch
            value={query}
            onChange={(q) => {
              setQuery(q);
              setRegion(null);
            }}
            onClose={() => {
              setQuery("");
              setSearchOpen(false);
            }}
          />
        ) : null}
        <MusclePills
          value={group}
          dimmed={query.trim() !== "" || region !== null}
          showToday={false}
          lead={
            searchOpen || query !== "" ? undefined : (
              <button
                type="button"
                aria-label="Search exercises"
                onClick={() => setSearchOpen(true)}
                className="mr-1 grid min-h-11 min-w-11 shrink-0 touch-manipulation place-items-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
              >
                <span aria-hidden className="grid size-9 place-items-center rounded-full bg-surface-1">
                  <Search size={18} strokeWidth={1.75} />
                </span>
              </button>
            )
          }
          onChange={(g) => {
            setGroup(g);
            setQuery("");
            setSearchOpen(false);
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
        unsent={unsent}
        showGroup={query.trim() !== "" || region !== null || group === "today"}
        canAdd={editable}
        editable={editable}
        onOpen={(id) => {
          const target = view.exercises.find((e) => e.exerciseId === id);
          setPreset(target ? searchPreset(target, query) : null);
          setOpenId(id);
        }}
        onEdit={(id) => setSheet({ editing: view.exercises.find((e) => e.exerciseId === id) ?? null })}
        onAddCustom={() => setSheet({ editing: null })}
      />

      {/* Feature 025's one-time review line sits after the list, so it never pushes today's exercises down. */}
      {review && !reviewHidden ? (
        <div role="status" className={`flex items-center gap-2 ${noticeWarnClass}`}>
          <span className="min-w-0 flex-1">{draftReviewLine(review.date, addDays(today, -1), review.sets)}</span>
          <button
            type="button"
            onClick={() => {
              markReviewSeen(username, review.date);
              router.push(`/workouts/gym?date=${review.date}`);
            }}
            className="min-h-11 shrink-0 touch-manipulation rounded-md px-2 font-medium text-ink underline underline-offset-4"
          >
            {UNTICKED_COPY.review}
          </button>
          <button
            type="button"
            aria-label={UNTICKED_COPY.dismissReview}
            onClick={() => markReviewSeen(username, review.date)}
            className="-mr-2 grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md text-muted hover:text-ink"
          >
            <X aria-hidden size={16} strokeWidth={1.75} />
          </button>
        </div>
      ) : null}

      {open ? (
        <GymDrawer
          key={`${date}:${open.exerciseId}:${open.pastQuestion ? "ask" : "ready"}`}
          preset={preset}
          onAnswered={() => router.refresh()}
          exercise={open}
          date={date}
          editable={editable}
          username={username}
          bodyWeightKg={view.bodyWeightKg}
          onClose={() => setOpenId(null)}
          onSynced={onSynced}
          onSessionEnd={onSessionEnd}
        />
      ) : null}

      <Toast message={toast} onDone={clearToast} />

      {repeat ? (
        <BottomSheet
          open={repeatOpen}
          onClose={() => setRepeatOpen(false)}
          label="Repeat last session"
          header={
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-base font-semibold">
                {repeatLabel(MUSCLE_GROUP_LABELS[repeat.group], shortDay(repeat.date), repeat.exercises.length)}
              </h2>
              <SheetClose />
            </div>
          }
          footer={
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">Sets are filled in but not ticked. Nothing counts until you tick a set.</p>
              <button
                type="button"
                className={`${buttonClass} w-full`}
                onClick={() => {
                  onRepeat();
                  setRepeatOpen(false);
                }}
              >
                Add
              </button>
            </div>
          }
        >
          <ul className="divide-y divide-hairline px-1">
            {repeat.exercises.map((e) => (
              <li key={e.exerciseId} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{e.name}</span>
                <span className="shrink-0 text-muted tabular-nums">
                  {e.last?.sets ? `${e.last.sets.length} ${e.last.sets.length === 1 ? "set" : "sets"}` : e.last ? `${e.last.minutes} min` : ""}
                  {e.last?.top ? ` · ${formatSetShort(e.last.top)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </BottomSheet>
      ) : null}

      {sheet ? (
        <CustomExerciseSheet
          editing={sheet.editing}
          defaultGroup={group === "today" ? "chest" : group}
          onClose={() => setSheet(null)}
          onSaved={onExerciseSaved}
          onRemoved={onExerciseRemoved}
        />
      ) : null}
    </div>
  );
}

/** Feature 045: the muscle tab the list opens on (the day's own exercises are on the Today card above it). */
function startGroup(view: GymView, openId: string | null): GymTab {
  const target = view.exercises.find((e) => e.exerciseId === openId);
  if (target) return target.group;
  return view.exercises.find((e) => e.entry !== null)?.group ?? "chest";
}
