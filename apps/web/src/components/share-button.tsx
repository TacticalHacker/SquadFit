"use client";

import { Share } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

// The sheet (canvas drawing, photo handling) loads only when someone taps Share.
const ShareSheet = dynamic(() => import("./share-sheet").then((m) => m.ShareSheet), { ssr: false });

/** Feature 016: opens the share sheet for one of the member's own workout days. */
export function ShareButton({ date, className, iconOnly = false }: { date: string; className?: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        {...(iconOnly ? { "aria-label": "Share" } : {})}
        className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors duration-150 active:duration-0 ${
          iconOnly ? "min-w-11 text-ink-2 hover:bg-press active:bg-press" : "px-3 text-accent hover:bg-surface-2 active:bg-line"
        } ${className ?? ""}`}
      >
        <Share aria-hidden size={18} strokeWidth={1.75} />
        {iconOnly ? null : "Share"}
      </button>
      {open ? <ShareSheet date={date} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
