"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Mic, MicOff, Minus, Plus } from "lucide-react";
import {
  CLASS_DEFAULT_MINUTES,
  MAX_MINUTES,
  MIN_MINUTES,
  addDays,
  parseClassUtterance,
  type ClassType,
  type DayRow,
  type DayView,
  type Focus,
  type Intensity,
} from "@calci/shared";
import { CLASS_NAME, VOICE_COPY, voiceSavedLine } from "@/lib/plain";
import { canListen, listen, type SpeechError } from "@/lib/speech";
import { send } from "@/lib/send";
import { speak, useVoiceReadBack } from "@/lib/voice-readback-pref";
import { logSpokenActivity } from "@/server/actions/workouts";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { ClassFields } from "./class-fields";
import {
  buttonClass,
  chipClass,
  iconButtonClass,
  inputClass,
  noticeErrorClass,
  noticeWarnClass,
  secondaryButtonClass,
} from "./form-bits";

/** What the member picked: one of their own activities, or a class type they don't have yet. */
type Pick = { kind: "activity"; workoutId: string } | { kind: "class"; classType: ClassType } | null;

const clamp = (m: number) => Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(m)));

/** Feature 041: "Say it". Speech (or typing) fills a preview; nothing is saved until Save. */
export function VoiceLogSheet({
  view,
  onSaved,
  onClose,
}: {
  view: DayView;
  onSaved: (view: DayView) => void;
  onClose: () => void;
}) {
  const own = useMemo(() => view.rows.filter((r) => !r.removed), [view.rows]);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<SpeechError | null>(null);
  const [supported] = useState(canListen);
  const [readBack, setReadBack] = useVoiceReadBack();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);

  // The member's own choices win over what was heard; a new sentence resets them.
  const [picked, setPicked] = useState<{ pick?: Pick; minutes?: number; intensity?: Intensity; focus?: Focus[] }>({});

  const parsed = useMemo(
    () => parseClassUtterance(text, own.map((r) => ({ workoutId: r.workoutId, name: r.name, classType: r.classType ?? null })), view.today),
    [text, own, view.today],
  );
  const heardPick: Pick = parsed.match
    ? parsed.match.kind === "activity"
      ? { kind: "activity", workoutId: parsed.match.workoutId }
      : { kind: "class", classType: parsed.match.classType }
    : null;
  const pick = picked.pick !== undefined ? picked.pick : heardPick;
  const row: DayRow | undefined = pick?.kind === "activity" ? own.find((r) => r.workoutId === pick.workoutId) : undefined;
  const classType: ClassType | null = pick?.kind === "class" ? pick.classType : (row?.classType ?? null);
  const name = pick?.kind === "class" ? CLASS_NAME[pick.classType] : (row?.name ?? null);
  const minutes = picked.minutes ?? parsed.minutes ?? row?.defaultMinutes ?? CLASS_DEFAULT_MINUTES;
  const intensity: Intensity | null = classType ? (picked.intensity ?? parsed.intensity ?? "moderate") : null;
  const focus: Focus[] = classType ? (picked.focus ?? parsed.focus) : [];
  const date = parsed.date;

  const setHeard = (t: string) => {
    setText(t);
    setPicked({});
  };

  const toggleListen = () => {
    if (listening) {
      stopRef.current?.();
      return;
    }
    setSpeechError(null);
    setListening(true);
    stopRef.current = listen({
      onText: setHeard,
      onError: setSpeechError,
      onEnd: () => {
        setListening(false);
        stopRef.current = null;
      },
    });
  };

  const save = () =>
    start(async () => {
      if (!pick || !name) return;
      setError(null);
      const r = await send(() => logSpokenActivity({
        date,
        workoutId: pick.kind === "activity" ? pick.workoutId : null,
        newClass: pick.kind === "class" ? { classType: pick.classType, name } : null,
        minutes,
        intensity,
        focus,
      }));
      if (!r.ok) return setError(r.error);
      if (readBack) speak(voiceSavedLine(name, minutes, intensity));
      onSaved(r.view);
      onClose();
    });

  const missingClasses = (["aerobics", "zumba", "power_yoga", "crossfit"] as const).filter((t) => !own.some((r) => r.classType === t));
  const dayLabel = date === view.today ? "Today" : date === addDays(view.today, -1) ? "Yesterday" : date;

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{VOICE_COPY.title}</h2>
      <SheetClose />
    </div>
  );
  const footer = (
    <button type="button" onClick={save} disabled={pending || !pick} className={`w-full ${buttonClass}`}>
      {VOICE_COPY.save}
      {name ? ` · ${dayLabel}` : ""}
    </button>
  );

  return (
    <BottomSheet open onClose={onClose} label={VOICE_COPY.title} header={header} footer={footer}>
      <div className="flex flex-col gap-5">
        {supported ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={toggleListen}
              aria-pressed={listening}
              className={`${secondaryButtonClass} ${listening ? "border-accent text-accent" : ""}`}
            >
              {listening ? <MicOff aria-hidden size={20} strokeWidth={1.75} /> : <Mic aria-hidden size={20} strokeWidth={1.75} />}
              {listening ? VOICE_COPY.listening : VOICE_COPY.talk}
            </button>
            <p className="text-sm text-muted">{VOICE_COPY.hint}</p>
          </div>
        ) : null}
        {speechError === "mic-off" ? <p className={noticeWarnClass}>{VOICE_COPY.micOff}</p> : null}
        {speechError === "no-speech" ? <p className={noticeWarnClass}>{VOICE_COPY.noSpeech}</p> : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="voice-text" className="text-sm font-medium text-ink">
            {VOICE_COPY.typeLabel}
          </label>
          <input
            id="voice-text"
            value={text}
            onChange={(e) => setHeard(e.target.value)}
            placeholder="45 min Zumba, hard, legs"
            enterKeyHint="done"
            autoComplete="off"
            className={inputClass}
            aria-describedby="voice-text-hint"
          />
          <p id="voice-text-hint" className="text-sm text-muted">
            {VOICE_COPY.typeHint}
          </p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-ink">{pick ? VOICE_COPY.activity : VOICE_COPY.pickActivity}</legend>
          <div className="flex flex-wrap gap-2">
            {own.map((r) => (
              <button
                key={r.workoutId}
                type="button"
                aria-pressed={pick?.kind === "activity" && pick.workoutId === r.workoutId}
                onClick={() => setPicked((p) => ({ ...p, pick: { kind: "activity", workoutId: r.workoutId } }))}
                className={chipClass(pick?.kind === "activity" && pick.workoutId === r.workoutId, true)}
              >
                {r.name}
              </button>
            ))}
            {missingClasses.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={pick?.kind === "class" && pick.classType === t}
                onClick={() => setPicked((p) => ({ ...p, pick: { kind: "class", classType: t } }))}
                className={chipClass(pick?.kind === "class" && pick.classType === t, true)}
              >
                + {CLASS_NAME[t]}
              </button>
            ))}
          </div>
          {pick?.kind === "class" ? <p className="text-sm text-muted">{VOICE_COPY.adds(CLASS_NAME[pick.classType])}</p> : null}
        </fieldset>

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">{VOICE_COPY.minutes}</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={minutes <= MIN_MINUTES}
              onClick={() => setPicked((p) => ({ ...p, minutes: clamp(minutes - 5) }))}
              aria-label="5 minutes less"
              className={iconButtonClass}
            >
              <Minus aria-hidden size={18} strokeWidth={1.75} />
            </button>
            <p className="w-16 text-center" aria-live="polite">
              <span className="font-mono text-2xl font-medium">{minutes}</span>
              <span className="ml-1 text-sm text-muted">min</span>
            </p>
            <button
              type="button"
              disabled={minutes >= MAX_MINUTES}
              onClick={() => setPicked((p) => ({ ...p, minutes: clamp(minutes + 5) }))}
              aria-label="5 minutes more"
              className={iconButtonClass}
            >
              <Plus aria-hidden size={18} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {classType ? (
          <ClassFields
            intensity={intensity ?? "moderate"}
            focus={focus}
            onIntensity={(i) => setPicked((p) => ({ ...p, intensity: i }))}
            onFocus={(f) => setPicked((p) => ({ ...p, focus: f }))}
          />
        ) : null}

        {parsed.dayLocked ? <p className={noticeWarnClass}>{VOICE_COPY.dayLocked}</p> : null}
        {error ? (
          <p role="alert" className={noticeErrorClass}>
            {error}
          </p>
        ) : null}

        <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={readBack} onChange={(e) => setReadBack(e.target.checked)} className="size-5 shrink-0 accent-accent" />
          {VOICE_COPY.readBack}
        </label>
      </div>
    </BottomSheet>
  );
}
