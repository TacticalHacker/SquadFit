"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import type { ProgramInfo, ProgramYou } from "@calci/shared";
import { PROGRAM_COPY, STICKER_LABEL, finaleLine } from "@/lib/plain";
import { SHARE_H, SHARE_W, drawProgramFinale, exportProgramFinale, loadShareFonts, type ShareFonts } from "@/lib/share-render";
import { buttonClass, cardClass, secondaryButtonClass } from "./form-bits";

/**
 * Feature 027 (US4, FR-021): the finale once the program has settled. The share image is drawn in the browser only;
 * the weight change is opt-in ("Show my weight change", off by default) and is never shown to the squad.
 */
export function ProgramFinale({ program, you }: { program: ProgramInfo; you: ProgramYou }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fonts, setFonts] = useState<ShareFonts | null>(null);
  const [showWeight, setShowWeight] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const cleared = you.clearedAt !== null;
  const change = you.goalProgress?.changeKg ?? null;
  const stickers = ([you.milestones.d7 ? STICKER_LABEL.d7 : null, you.milestones.d14 ? STICKER_LABEL.d14 : null, cleared ? STICKER_LABEL.cleared : null] as (string | null)[]).filter(
    (s): s is string => s !== null,
  );

  useEffect(() => {
    let live = true;
    void loadShareFonts().then((f) => live && setFonts(f));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !fonts) return;
    drawProgramFinale(ctx, {
      name: program.name,
      countedDays: you.countedDays,
      windowDays: you.windowDays,
      cleared,
      weightChangeKg: showWeight ? change : null,
      stickers,
      fonts,
    });
  });

  const share = async () => {
    setMessage(null);
    if (!canvas.current) return;
    let file: File;
    try {
      file = await exportProgramFinale(canvas.current, program.programId);
    } catch {
      setMessage("Couldn't make the image.");
      return;
    }
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: program.name }).catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setMessage("Couldn't share. Try Download instead.");
      });
      return;
    }
    download(file);
  };
  const download = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-labelledby="program-finale" className={`${cardClass} flex flex-col gap-3 p-4`}>
      <h2 id="program-finale" className="text-xl font-semibold">
        {PROGRAM_COPY.finale}
      </h2>
      <p className="text-ink-2">{finaleLine(you.countedDays, cleared)}</p>
      <canvas ref={canvas} width={SHARE_W} height={SHARE_H} aria-label="Share image preview" className="mx-auto w-48 rounded-md border border-line" />
      {change !== null ? (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={showWeight} onChange={(e) => setShowWeight(e.target.checked)} className="size-5 accent-[var(--accent-fill)]" />
          {PROGRAM_COPY.showWeight}
        </label>
      ) : null}
      {message ? (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!fonts} onClick={() => void share()} className={buttonClass}>
          <Share2 aria-hidden size={18} strokeWidth={1.75} />
          {PROGRAM_COPY.share}
        </button>
        <button
          type="button"
          disabled={!fonts}
          onClick={() => {
            if (canvas.current) void exportProgramFinale(canvas.current, program.programId).then(download, () => setMessage("Couldn't make the image."));
          }}
          className={secondaryButtonClass}
        >
          <Download aria-hidden size={18} strokeWidth={1.75} />
          Download
        </button>
      </div>
    </section>
  );
}
