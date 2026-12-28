"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import type { PulseMember, PulseRaid, SquadPulse } from "@calci/shared";
import { PULSE_COPY, WRAPPED_COPY, raidGainLabel, raidTodayLine, raidTonnesLine, stripSummaryLine, trainedTodayLine, trainingNowLine, stripLeagueLine, pulseProgramLine } from "@/lib/plain";
import { onSaved } from "@/lib/saved-event";
import { MemberColors } from "@/lib/member-color";
import { useWrappedSeen } from "@/lib/wrapped-flags";
import { answerTrainingPrompt, loadSquadPulse } from "@/server/actions/squad";
import { Avatar } from "./avatar";
import { MemberColorsProvider, useMemberColors } from "./member-colors";
import { chromeButtonClass, linkClass, secondaryButtonClass } from "./form-bits";
import { RaidSplitBar } from "./raid-split-bar";

const MAX_AVATARS = 6;
const POLL_MS = 60_000;
const AVATAR = 32;
const todayHref = (userId: string) => `/squad/today#member-${userId}`;

/** Folded or open, remembered on this device: the logger comes first, the squad is one tap away. */
const OPEN_KEY = "sf:squadstrip:v1";
const OPEN_EVENT = "sf:squadstrip-change";
function subscribeOpen(onChange: () => void) {
  window.addEventListener(OPEN_EVENT, onChange);
  return () => window.removeEventListener(OPEN_EVENT, onChange);
}
function readOpen(): boolean {
  try {
    return window.localStorage.getItem(OPEN_KEY) === "open";
  } catch {
    return false;
  }
}
function writeOpen(open: boolean) {
  try {
    window.localStorage.setItem(OPEN_KEY, open ? "open" : "closed");
  } catch {
    // private mode: the choice just isn't remembered
  }
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Feature 023: the squad on the Workouts screen (today only). Who trained today, who is training now (opt-in), the live
 * raid's pace, and the one-time "training now" prompt. Data comes with the page (and its refresh after every save);
 * between saves it polls every 60 s while the tab is visible, through a Server Action.
 */
export function SquadStrip({ initial, username }: { initial: SquadPulse; username: string }) {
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

  const open = useSyncExternalStore(subscribeOpen, readOpen, () => false);
  const panelId = useId();

  // Feature 038: until Wrapped is opened on this phone, its line takes the summary's place (same height).
  const wrappedSeen = useWrappedSeen(username, false);
  const wrappedLine = pulse.wrappedOpen && !wrappedSeen;

  const showMembers = pulse.members.length > 1;
  const hasDetails = showMembers || pulse.raid !== null || pulse.you.askTrainingNow || pulse.program !== null;
  if (!hasDetails && !wrappedLine) return null;

  const summary = stripSummaryLine({
    trained: pulse.members.filter((m) => m.trainedToday).length,
    total: pulse.members.length,
    nowNames: pulse.members.filter((m) => m.trainingNow && !m.isYou).map((m) => m.displayName),
    rank: pulse.league?.rank ?? null,
    raidPct: pulse.raid && pulse.raid.targetKg > 0 ? Math.floor((pulse.raid.totalKg / pulse.raid.targetKg) * 100) : null,
  });
  const liveNow = pulse.members.some((m) => m.trainingNow && !m.isYou);
  const gainFlash = gain && !open ? <span className="fade-in ml-2 font-medium text-accent">{raidGainLabel(gain.kg)}</span> : null;
  const chevron = <ChevronDown aria-hidden size={18} strokeWidth={1.75} className={`shrink-0 text-muted ${open ? "rotate-180" : ""}`} />;

  return (
    <section aria-label="Your squad today" className="flex flex-col gap-2">
      {wrappedLine ? (
        // A button can't hold a link, so the row splits: the line opens Wrapped, the chevron still folds the strip.
        <div className="flex min-h-11 items-center gap-1">
          <Link
            href="/wrapped"
            className="-ml-2 flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
          >
            {/* Open, the faces are in the details below, so they show once (feature 045). */}
            {showMembers && !open ? <MiniAvatars members={pulse.members} /> : null}
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {WRAPPED_COPY.ready}
              {gainFlash}
            </span>
          </Link>
          {hasDetails ? (
            <button type="button" onClick={() => writeOpen(!open)} aria-expanded={open} aria-controls={panelId} className={`-mr-3 ${chromeButtonClass}`}>
              <span className="sr-only">{open ? PULSE_COPY.hide : PULSE_COPY.show}</span>
              {chevron}
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => writeOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] min-w-0 items-center gap-2.5 rounded-md px-2 text-left transition-colors duration-150 hover:bg-press active:bg-press active:duration-0"
        >
          {/* Feature 045: open, the faces, "N of M trained today" and the league line are all in the details below, so
              the row shows only its title; folded, it keeps the faces and the summary. */}
          {showMembers && !open ? <MiniAvatars members={pulse.members} /> : null}
          {liveNow && !open ? <span aria-hidden className="training-ring size-2 shrink-0 rounded-full bg-accent-fill" /> : null}
          <span className={`min-w-0 flex-1 truncate text-sm tabular-nums ${open ? "font-medium text-ink" : "text-ink-2"}`}>
            {open ? PULSE_COPY.squad : summary || PULSE_COPY.squad}
            {gainFlash}
          </span>
          <span className="sr-only">{open ? PULSE_COPY.hide : PULSE_COPY.show}</span>
          {chevron}
        </button>
      )}
      {open && hasDetails ? <SquadDetails id={panelId} pulse={pulse} showMembers={showMembers} gainKg={gain?.kg ?? null} onAnswered={() => loadSquadPulse().then((p) => p && setPulse(p))} /> : null}
    </section>
  );
}

/** Up to four faces, decorative: the row itself is the button. Trained today = accent ring, not yet = faded. */
function MiniAvatars({ members }: { members: readonly PulseMember[] }) {
  return (
    <span aria-hidden className="flex shrink-0 -space-x-1.5">
      {members.slice(0, 4).map((m) => (
        <span
          key={m.userId}
          className={`rounded-full ring-2 ${m.trainedToday || m.trainingNow ? "ring-accent" : "opacity-45 ring-paper grayscale"}`}
        >
          <Avatar displayName={m.displayName} avatarUrl={m.avatarUrl} userId={m.userId} size={24} />
        </span>
      ))}
    </span>
  );
}

function SquadDetails({
  id,
  pulse,
  showMembers,
  gainKg,
  onAnswered,
}: {
  id: string;
  pulse: SquadPulse;
  showMembers: boolean;
  gainKg: number | null;
  onAnswered: () => void;
}) {
  // Feature 045: the open strip colours each friend (avatar ring, raid bar) from the members it already has.
  const colors = useMemo(() => new MemberColors(pulse.members.map((m) => m.userId)), [pulse.members]);
  return (
    <MemberColorsProvider value={colors}>
      <div id={id} className="flex flex-col gap-2">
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
        {pulse.you.askTrainingNow ? <TrainingPrompt onAnswered={onAnswered} /> : null}
        {pulse.raid ? <RaidPace raid={pulse.raid} gainKg={gainKg} /> : null}
      </div>
    </MemberColorsProvider>
  );
}

function Members({ members }: { members: readonly PulseMember[] }) {
  const shown = members.slice(0, MAX_AVATARS);
  const more = members.length - shown.length;
  const trained = members.filter((m) => m.trainedToday).length;
  const now = members.filter((m) => m.trainingNow && !m.isYou);
  const nowLine = trainingNowLine(now.map((m) => m.displayName));
  const colors = useMemberColors();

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
                {/* Trained: a full-strength ring in the friend's own colour (feature 045; accent without one). Not yet: no ring, faded and grey. */}
                {m.trainedToday || m.trainingNow ? (
                  <span
                    aria-hidden
                    className={`absolute inset-[3px] rounded-full border-[2.5px] ${colors.borderClass(m.userId) ?? "border-accent"} ${m.trainingNow ? "training-ring" : ""}`}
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
