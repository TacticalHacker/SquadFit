"use client";

import { useEffect, useState } from "react";

const TOAST_MS = 3000;
/** Matches the exit transition below; afterwards the hidden button is unmounted. */
const EXIT_MS = 150;

/**
 * Feature 019: a small status toast. Closes after 3 s or on tap; only the toast itself takes taps.
 * It fades and rises 8 px in (200 ms) and fades out a little faster (150 ms). Both are transitions, so a new
 * message mid-exit retargets instead of restarting. With reduced motion the global rule makes both instant.
 */
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  // The last message, kept on screen while it fades out.
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(t);
  }, [message, onDone]);

  useEffect(() => {
    if (message) return;
    const t = setTimeout(() => setShown(null), EXIT_MS);
    return () => clearTimeout(t);
  }, [message]);

  const visible = Boolean(message);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      {shown ? (
        <button
          type="button"
          onClick={onDone}
          aria-hidden={!visible}
          tabIndex={visible ? 0 : -1}
          className={`rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-[opacity,translate] ease-out starting:translate-y-2 starting:opacity-0 ${
            visible ? "pointer-events-auto translate-y-0 opacity-100 duration-200" : "translate-y-1 opacity-0 duration-150"
          }`}
        >
          {shown}
        </button>
      ) : null}
    </div>
  );
}
