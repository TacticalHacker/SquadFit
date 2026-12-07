"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { PulseMember, PulseRaid, SquadPulse } from "@calci/shared";
import { PULSE_COPY, raidGainLabel, raidTodayLine, raidTonnesLine, trainedTodayLine, trainingNowLine, stripLeagueLine, pulseProgramLine } from "@/lib/plain";
import { onSaved } from "@/lib/saved-event";
import { answerTrainingPrompt, loadSquadPulse } from "@/server/actions/squad";
import { Avatar } from "./avatar";
import { linkClass, secondaryButtonClass } from "./form-bits";
import { RaidSplitBar } from "./raid-split-bar";

const MAX_AVATARS = 6;
const POLL_MS = 60_000;
const AVATAR = 32;
const todayHref = (userId: string) => `/squad/today#member-${userId}`;

/**
 * Feature 023: the squad on the Workouts screen (today only). Who trained today, who is training now (opt-in), the live
 * raid's pace, and the one-time "training now" prompt. Data comes with the page (and its refresh after every save);
 * between saves it polls every 60 s while the tab is visible, through a Server Action.
 */
export function SquadStrip({ initial }: { initial: SquadPulse }) {
  const [pulse, setPulse] = useState(initial);
  const [seen, setSeen] = useState(initial);
  // A page refresh (after a save) brings fresh server data: adopt it.
  if (initial !== seen) {
    setSeen(initial);
    setPulse(initial);
  }

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await loadSquadPulse();
      if (!cancelled && next) setPulse(next);
    };
    const id = window.setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const [gain, setGain] = useState<{ kg: number; at: number } | null>(null);
  useEffect(() => onSaved(({ raidKg }) => raidKg > 0 && setGain({ kg: raidKg, at: Date.now() })), []);
  useEffect(() => {
    if (!gain) return;
    const t = window.setTimeout(() => setGain(null), 2000);
    return () => window.clearTimeout(t);
  }, [gain]);

  const showMembers = pulse.members.length > 1;
  if (!showMembers && !pulse.raid && !pulse.you.askTrainingNow && !pulse.program) return null;

  return (
    <section aria-label="Your squad today" className="flex flex-col gap-2">
      {showMembers ? <Members members={pulse.members} /> : null}
      {pulse.league ? (
        // Feature 026: "#2 this week · 12 behind Amit", or the join line before scoring; opens the league.
        <Link href="/squad#league" className="inline-flex min-h-8 items-center self-start text-xs font-medium text-ink-2 tabular-nums hover:text-ink">
          {stripLeagueLine(pulse.league)}
        </Link>
      ) : null}
      {pulse.program ? (
        // Feature 027: "Day 12 of 30 · one more meal and today counts", or the upcoming teaser; opens the program card.
        <Link href="/squad#program" className="inline-flex min-h-8 items-center self-start text-xs font-medium text-ink-2 tabular-nums hover:text-ink">
          {pulseProgramLine(pulse.program)}
        </Link>
      ) : null}
      {pulse.you.askTrainingNow ? <TrainingPrompt onAnswered={() => loadSquadPulse().then((p) => p && setPulse(p))} /> : null}
      {pulse.raid ? <RaidPace raid={pulse.raid} gainKg={gain?.kg ?? null} /> : null}
    </section>
  );
}

function Members({ members }: { members: readonly PulseMember[] }) {
  const shown = members.slice(0, MAX_AVATARS);
  const more = members.length - shown.length;
  const trained = members.filter((m) => m.trainedToday).length;
  const now = members.filter((m) => m.trainingNow && !m.isYou);
  const nowLine = trainingNowLine(now.map((m) => m.displayName));

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <ul aria-label="Squad members" className="flex items-center -space-x-2">
          {shown.map((m) => (
            <li key={m.userId}>
              <Link
                href={todayHref(m.userId)}
                aria-label={memberLabel(m)}
                className="relative grid min-h-11 min-w-11 place-items-center rounded-full"
              >
                {/* Trained: a full-strength turmeric ring. Not yet: no ring, faded and grey. */}
                {m.trainedToday || m.trainingNow ? (
                  <span
                    aria-hidden
                    className={`absolute inset-[3px] rounded-full border-[2.5px] border-accent-fill ${m.trainingNow ? "training-ring" : ""}`}
                  />
                ) : null}
                <span className={m.trainedToday || m.trainingNow ? "" : "opacity-45 grayscale"}>
                  <Avatar displayName={m.displayName} avatarUrl={m.avatarUrl} userId={m.userId} size={AVATAR} />
                </span>
              </Link>
            </li>
          ))}
          {more > 0 ? (
            <li>
              <Link
                href="/squad/today"
                aria-label={`${more} more`}
                className="ml-3 flex min-h-11 min-w-11 items-center justify-center rounded-full text-xs font-medium text-ink-2"
              >
                +{more}
              </Link>
            </li>
          ) : null}
        </ul>
        <Link href="/squad" className="inline-flex min-h-11 shrink-0 items-center text-xs text-muted tabular-nums hover:text-ink">
          {trainedTodayLine(trained, members.length)}
        </Link>
      </div>
      {nowLine ? (
        <Link href={todayHref(now[0]!.userId)} className="inline-flex min-h-8 items-center gap-2 self-start text-xs font-medium text-ink">
          <span aria-hidden className="training-ring size-2 rounded-full bg-accent-fill" />
          {nowLine}
        </Link>
      ) : null}
    </div>
  );
}

const memberLabel = (m: PulseMember) =>
  `${m.isYou ? "You" : m.displayName}: ${m.trainingNow ? "training now" : m.trainedToday ? "trained today" : "not trained yet today"}`;

function TrainingPrompt({ onAnswered }: { onAnswered: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const answer = (on: boolean) =>
    startTransition(async () => {
      const r = await answerTrainingPrompt(on);
      if (!r.ok) return setError(r.error);
      onAnswered();
    });
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface-1 p-3">
      <p className="text-sm font-medium text-ink">{PULSE_COPY.prompt}</p>
      <p className="text-sm text-muted">{PULSE_COPY.promptHint}</p>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => answer(true)} className={`${secondaryButtonClass} text-sm`}>
          {PULSE_COPY.turnOn}
        </button>
        <button type="button" disabled={pending} onClick={() => answer(false)} className={`${linkClass} min-h-11 px-2 text-sm`}>
          {PULSE_COPY.notNow}
        </button>
      </div>
    </div>
  );
}

function RaidPace({ raid, gainKg }: { raid: PulseRaid; gainKg: number | null }) {
  const pct = raid.targetKg > 0 ? Math.floor((raid.totalKg / raid.targetKg) * 100) : 0;
  return (
    <Link href="/squad#raid" aria-label={`${raid.name}: ${raidTonnesLine(raid.totalKg, raid.targetKg)}`} className="flex flex-col gap-1 rounded-md active:bg-press">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-medium text-ink">{raid.name}</span>
        <span className="flex shrink-0 items-baseline gap-2 text-sm tabular-nums text-ink-2">
          {gainKg ? (
            <span key={gainKg} className="fade-in font-medium text-accent">
              {raidGainLabel(gainKg)}
            </span>
          ) : null}
          {raidTonnesLine(raid.totalKg, raid.targetKg)}
        </span>
      </div>
      {raid.split ? (
        <RaidSplitBar split={raid.split} totalKg={raid.totalKg} targetKg={raid.targetKg} pct={pct} pace={raid.pace} compact />
      ) : (
        <div role="progressbar" aria-label="Squad progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)} className="relative h-1.5 overflow-hidden rounded-md bg-surface-2">
          <div className="h-full bg-accent-fill transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%` }} />
          {raid.pace !== null ? (
            <div aria-hidden className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `calc(${raid.pace * 100}% - 1px)` }} title="Where the squad should be by now" />
          ) : null}
        </div>
      )}
      <p className={`text-xs tabular-nums ${raid.todayDone ? "font-medium text-accent" : "text-muted"}`}>
        {raid.todayDone ? PULSE_COPY.shareDone : raidTodayLine(raid.todayKg, raid.targetTodayKg, raid.daysLeft)}
      </p>
    </Link>
  );
}
