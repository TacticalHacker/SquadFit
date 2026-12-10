"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeSaveResults, syncBody, type DrawerState, type GymSaveResult } from "@calci/shared";
import { saveGymEntry, type ActionFail } from "@/server/actions/gym";
import { browserStorage, clearDraft, saveDraft } from "./gym-draft";
import { OFFLINE_COPY } from "./plain";
import { send } from "./send";

/** Feature 031: ticks and edits within this pause go out as one save. */
const GROUP_MS = 800;

export type SyncStatus = "idle" | "saving" | "saved" | "unsent" | "refused";

/**
 * The server said no and asking again won't change it. Anything else (no signal, a timeout, the Next server not
 * reaching the API: `code` null) is kept on the phone and tried again.
 */
const REFUSALS = new Set(["DAY_LOCKED", "VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN"]);

const bodyKey = (state: DrawerState) => JSON.stringify(syncBody(state));
const isEmpty = (state: DrawerState) => {
  const body = syncBody(state);
  return "sets" in body && body.sets.length === 0;
};

/**
 * Tick saves the set (feature 031, contracts/drawer-sync.md). One engine per open strength drawer:
 * - `schedule(state)` saves after a short pause; `finish(state)` saves now and ends the session when the last save
 *   returns (the drawer may already be gone: the callbacks belong to GymScreen, which stays).
 * - One save in flight; a change made meanwhile is sent when it returns, so the server ends on the last screen state.
 * - A save that can't reach the server keeps the state on this phone as an "unsent" draft and retries when the browser
 *   is back online while the drawer is open. Any other refusal stops automatic saves.
 * Untouched prefills never leave the phone and an empty set list is never sent (removing is explicit).
 */
export function useGymSync(o: {
  date: string;
  exerciseId: string;
  username: string;
  /** False on locked days and for cardio: nothing is ever sent automatically. */
  enabled: boolean;
  /** The body the server already holds (the saved entry as opened), or null when there is none. */
  savedBody: string | null;
  baseUpdatedAt: string | null;
  /** Opened from a draft an earlier save couldn't send. */
  startUnsent: boolean;
  onSynced: (r: GymSaveResult) => void;
  onRefused: (f: ActionFail) => void;
  /** Called once, after the drawer closed and its last save returned: the summed result, or null when nothing saved. */
  onSessionEnd: (merged: GymSaveResult | null) => void;
}) {
  const opts = useRef(o);
  useEffect(() => {
    opts.current = o;
  });

  const [status, setStatus] = useState<SyncStatus>(o.startUnsent ? "unsent" : "idle");
  const statusRef = useRef<SyncStatus>(status);
  const set = (s: SyncStatus) => {
    statusRef.current = s;
    setStatus(s);
  };

  const latest = useRef<DrawerState | null>(null);
  const lastSent = useRef<string | null>(o.savedBody);
  const base = useRef<string | null>(o.baseUpdatedAt);
  const inFlight = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const session = useRef<GymSaveResult | null>(null);
  const closing = useRef(false);
  const ended = useRef(false);
  const idleWaiters = useRef<(() => void)[]>([]);

  const end = () => {
    if (!closing.current || ended.current) return;
    ended.current = true;
    opts.current.onSessionEnd(session.current);
  };
  const settle = () => {
    for (const w of idleWaiters.current.splice(0)) w();
    end();
  };

  const keepOnPhone = (state: DrawerState, unsent: boolean) => {
    const { username, date, exerciseId } = opts.current;
    saveDraft(browserStorage(), username, date, exerciseId, state, base.current, new Date().toISOString(), { unsent });
  };

  const run = async (): Promise<void> => {
    const { enabled, date, exerciseId, username } = opts.current;
    const state = latest.current;
    if (!enabled || statusRef.current === "refused" || !state) return settle();
    if (inFlight.current) {
      again.current = true;
      return;
    }
    const key = bodyKey(state);
    if (key === lastSent.current || isEmpty(state)) {
      if (statusRef.current === "saving") set("saved");
      return settle();
    }
    inFlight.current = true;
    set("saving");
    const body = syncBody(state);
    const r = await send(() => saveGymEntry(date, exerciseId, body), OFFLINE_COPY.sets);
    inFlight.current = false;
    if (r.ok) {
      lastSent.current = key;
      base.current = r.result.entry?.updatedAt ?? null;
      session.current = mergeSaveResults(session.current, r.result);
      opts.current.onSynced(r.result);
      // Everything on screen is on the server now (prefills come back from last time on reopen).
      if (latest.current === state) clearDraft(browserStorage(), username, date, exerciseId);
      set("saved");
    } else if (r.code === "NETWORK" || !REFUSALS.has(r.code ?? "")) {
      again.current = false;
      keepOnPhone(latest.current ?? state, true);
      set("unsent");
      return settle();
    } else {
      again.current = false;
      set("refused");
      opts.current.onRefused(r);
      return settle();
    }
    if (again.current) {
      again.current = false;
      return run();
    }
    settle();
  };

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** A change that saves on its own: send it after a short pause. */
  const schedule = useCallback((state: DrawerState) => {
    latest.current = state;
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      void run();
    }, GROUP_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run reads only refs
  }, []);

  /** Send now (or right after the save in flight). */
  const flush = useCallback((state: DrawerState) => {
    latest.current = state;
    clearTimer();
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run reads only refs
  }, []);

  /**
   * The drawer is closing with this state: keep it on the phone until the server has it, send it, then end the
   * session once the last save returns. Never waits: the member is already back on the list.
   */
  const finish = (state: DrawerState) => {
    closing.current = true;
    latest.current = state;
    clearTimer();
    const { enabled, username, date, exerciseId } = opts.current;
    const status = statusRef.current;
    if (enabled && status !== "refused" && !isEmpty(state) && bodyKey(state) !== lastSent.current) {
      keepOnPhone(state, status === "unsent");
      void run();
      return;
    }
    if (enabled && (status === "idle" || status === "saved") && !isEmpty(state) && bodyKey(state) === lastSent.current) {
      // Everything is on the server: it is the day's record, so the on-phone copy goes.
      clearDraft(browserStorage(), username, date, exerciseId);
    } else if (state.dirty) {
      // Prefills only (Repeat), or sets the server refused: keep them on the phone as before.
      keepOnPhone(state, status === "unsent");
    }
    if (!inFlight.current) settle();
  };

  /** Cancels a waiting save and resolves when none is in flight (used before removing the exercise from the day). */
  const stop = () => {
    clearTimer();
    latest.current = null;
    again.current = false;
    return inFlight.current ? new Promise<void>((resolve) => idleWaiters.current.push(resolve)) : Promise.resolve();
  };

  /** Ends the session without sending (remove, discard-all), adding a last result such as the removal's. */
  const close = (last: GymSaveResult | null = null) => {
    closing.current = true;
    if (last) session.current = mergeSaveResults(session.current, last);
    end();
  };

  // Back online (or back in the app) with sets not sent: try again. Leaving the app (lock screen, app switch) with a
  // save still waiting: keep it on the phone at once (timers may not run in the background) and send it now.
  useEffect(() => {
    const retry = () => {
      if (statusRef.current === "unsent" && navigator.onLine !== false && document.visibilityState === "visible") void run();
    };
    const hide = () => {
      if (document.visibilityState === "visible" || !timer.current || !latest.current) return;
      keepOnPhone(latest.current, statusRef.current === "unsent");
      clearTimer();
      void run();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run reads only refs
  }, []);

  return {
    status,
    schedule,
    flush,
    finish,
    stop,
    close,
    /** True when the screen holds a change the server doesn't have yet. */
    differs: (state: DrawerState) => !isEmpty(state) && bodyKey(state) !== lastSent.current,
  };
}
