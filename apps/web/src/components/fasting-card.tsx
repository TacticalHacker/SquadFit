"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ChevronRight, Timer } from "lucide-react";
import { addDays, fastingDisplay, localDate, zonedInstant, type FastingView } from "@calci/shared";
import { FASTING_COPY, fastDuration, fastingLast7Line, fastingPlanLabel, fastingRecapLine, proteinTipLine } from "@/lib/plain";
import { fastNow } from "@/server/actions/fasting";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, cardClass, inputClass, linkClass, noticeErrorClass, secondaryButtonClass } from "./form-bits";
import { send } from "@/lib/send";

const TICK_MS = 30_000;

const clock = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** The latest moment at `hhmm` (member's timezone) that is not in the future: today's, else yesterday's. */
function latestAt(hhmm: string, timeZone: string): string {
  const today = localDate(new Date(), timeZone);
  const t = zonedInstant(today, hhmm, timeZone);
  return Date.parse(t) <= Date.now() ? t : zonedInstant(addDays(today, -1), hhmm, timeZone);
}

/**
 * Fasting timer at the top of the Food tab (today only, tracker on). The server derives the fast from meal log times
 * and manual overrides; this card only ticks between refreshes. Personal: never shown to anyone else.
 */
export function FastingCard({ view, timezone }: { view: FastingView; timezone: string }) {
  const router = useRouter();
  // null until mounted: server and browser clocks differ, so the first render shows a clock-free line.
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const d = now === null ? initialDisplay(view) : fastingDisplay(view, now);
  // The window closed while the page was open: the server knows when the next fast started.
  useEffect(() => {
    if (d.state === "stale") router.refresh();
  }, [d.state, router]);

  function act(input: Parameters<typeof fastNow>[0], close = true) {
    setError(null);
    startTransition(async () => {
      const r = await send(() => fastNow(input));
      if (!r.ok) return setError(r.error);
      if (close) setOpen(false);
      router.refresh();
    });
  }

  const tip = view.lowIntake ? FASTING_COPY.lowIntake : d.state === "reached" ? proteinTipLine(view.proteinTip.lo, view.proteinTip.hi) : null;
  const fasting = d.state === "fasting" || d.state === "reached" || d.state === "cap";

  return (
    <section aria-label={FASTING_COPY.heading} className={`overflow-hidden ${cardClass}`}>
      {d.state === "unknown" ? (
        <StartTimeForm
          lastMealAt={view.lastMealAt}
          timezone={timezone}
          pending={pending}
          onSet={(at) => act({ fast: "start", at }, false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-2 active:bg-surface-2 active:duration-0"
        >
          <span className="flex items-center gap-2">
            <Timer aria-hidden size={18} strokeWidth={1.75} className={d.state === "reached" ? "text-accent" : "text-muted"} />
            <span className="min-w-0 flex-1 text-sm">
              {now === null && view.phase === "fasting" && view.startAt ? (
                <span className="font-semibold text-ink">Fasting since {clock(view.startAt, timezone)}</span>
              ) : (
                <Headline state={d.state} elapsedMin={d.elapsedMin} view={view} timezone={timezone} />
              )}
            </span>
            <ChevronRight aria-hidden size={16} strokeWidth={1.75} className="text-faint" />
          </span>
          {d.state === "fasting" && now !== null ? (
            <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-surface-2">
              <span className="block h-full rounded-full bg-accent-fill" style={{ width: `${Math.round(d.progress * 100)}%` }} />
            </span>
          ) : null}
        </button>
      )}
      {tip || view.lastWeekHit !== null ? (
        <div className="flex flex-col gap-1 border-t border-line px-4 py-2 text-sm text-muted">
          {tip ? <p className={view.lowIntake ? "text-ink" : ""}>{tip}</p> : null}
          {view.lastWeekHit !== null ? <p>{fastingRecapLine(view.lastWeekHit)}</p> : null}
        </div>
      ) : null}
      {error && !open ? <p className={`m-3 ${noticeErrorClass}`}>{error}</p> : null}

      {open ? (
        <BottomSheet
          open
          onClose={() => setOpen(false)}
          label={FASTING_COPY.sheetTitle}
          header={
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                {FASTING_COPY.sheetTitle} · {fastingPlanLabel(view.plan, view.fastHours)}
              </h2>
              <SheetClose />
            </div>
          }
        >
          <div className="flex flex-col gap-4 pb-2">
            {fasting && view.startAt ? (
              <StartEditor key={view.startAt} startAt={view.startAt} timezone={timezone} pending={pending} onSave={(at) => act({ fast: "start", at })} />
            ) : null}
            {error ? <p className={noticeErrorClass}>{error}</p> : null}
            {fasting ? (
              <button type="button" disabled={pending} onClick={() => act({ fast: "end" })} className={buttonClass}>
                {FASTING_COPY.endNow}
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => act({ fast: "start" })} className={buttonClass}>
                {FASTING_COPY.startNow}
              </button>
            )}
            <p className="text-sm text-muted">{fastingLast7Line(view.last7Hit)}</p>
            <p className="text-sm text-muted">{FASTING_COPY.ignored}</p>
            <p className="text-sm">
              <Link href="/settings#fasting" className={linkClass}>
                {FASTING_COPY.settingsLink}
              </Link>
            </p>
          </div>
        </BottomSheet>
      ) : null}
    </section>
  );
}

/** Before the browser clock is known: the phase from the server only, so server and client render the same. */
function initialDisplay(view: FastingView): ReturnType<typeof fastingDisplay> {
  return { state: view.phase === "window" ? "window" : view.phase === "unknown" ? "unknown" : "fasting", elapsedMin: 0, progress: 0 };
}

function Headline({ state, elapsedMin, view, timezone }: { state: string; elapsedMin: number; view: FastingView; timezone: string }) {
  if (state === "window" || state === "stale") {
    return (
      <>
        <span className="font-semibold text-ink">Eating window</span>
        {view.closesAt ? <span className="text-muted"> · closes {clock(view.closesAt, timezone)}</span> : null}
      </>
    );
  }
  if (state === "cap") {
    return (
      <>
        <span className="font-semibold text-ink">20h</span>
        <span className="text-muted"> · {FASTING_COPY.timeToEat}</span>
      </>
    );
  }
  if (state === "reached") {
    return (
      <span className="font-semibold text-accent">
        {view.fastHours}h done · {FASTING_COPY.windowOpen}
      </span>
    );
  }
  return (
    <>
      <span className="font-semibold text-ink">Fasting · {fastDuration(elapsedMin)}</span>
      {view.opensAt ? <span className="text-muted"> · window opens {clock(view.opensAt, timezone)}</span> : null}
    </>
  );
}

/** No known start (no meal logged last evening): ask instead of guessing. */
function StartTimeForm({ lastMealAt, timezone, pending, onSet }: { lastMealAt: string | null; timezone: string; pending: boolean; onSet: (at: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex flex-col gap-2 px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (value) onSet(latestAt(value, timezone));
      }}
    >
      <p className="flex items-center gap-2 text-sm">
        <Timer aria-hidden size={18} strokeWidth={1.75} className="text-muted" />
        <span className="font-semibold text-ink">{FASTING_COPY.startTime}</span>
        {lastMealAt ? <span className="text-muted">Last logged meal {clock(lastMealAt, timezone)}</span> : null}
      </p>
      <div className="flex items-center gap-2">
        <label htmlFor="fast-last-meal" className="shrink-0 text-sm text-muted">
          {FASTING_COPY.lastMealAt}
        </label>
        <input id="fast-last-meal" type="time" required value={value} onChange={(e) => setValue(e.target.value)} className={`w-32 ${inputClass}`} />
        <button type="submit" disabled={pending || !value} className={secondaryButtonClass}>
          {FASTING_COPY.setStart}
        </button>
      </div>
    </form>
  );
}

function StartEditor({ startAt, timezone, pending, onSave }: { startAt: string; timezone: string; pending: boolean; onSave: (at: string) => void }) {
  const initial = clock(startAt, timezone);
  const [value, setValue] = useState(initial);
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value && value !== initial) onSave(latestAt(value, timezone));
      }}
    >
      <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-ink">
        {FASTING_COPY.startedAt}
        <input type="time" required value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
      </label>
      <button type="submit" disabled={pending || !value || value === initial} className={secondaryButtonClass}>
        {FASTING_COPY.saveStart}
      </button>
    </form>
  );
}
