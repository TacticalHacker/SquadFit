"use client";

import { useEffect, useRef, useState } from "react";
import { Share2 } from "lucide-react";
import { buildRace, shareDots, type WrappedResponse, type WrappedRoast } from "@calci/shared";
import { buttonClass, chipClass, linkClass } from "@/components/form-bits";
import { ROAST_COPY, SHARE_HINT, WRAPPED_COPY, WRAPPED_SHARE_COPY, roastText } from "@/lib/plain";
import { SHARE_H, SHARE_W, drawWrapped, exportWrapped, loadWrappedFonts } from "@/lib/share-render";

function canShare(file: File) {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The last card: a preview of the 9:16 image and **Share to Stories**. The image is drawn in the browser from the
 * member's own figures only; other runners are unnamed dots (SC-005). `roast` is the one to put on it, when roasts are
 * on, and `onTurnRoastsOn` adds the way back while they aren't.
 */
export function WrappedShare({
  data,
  roast,
  onTurnRoastsOn,
}: {
  data: WrappedResponse;
  roast: WrappedRoast | null;
  onTurnRoastsOn: (() => void) | null;
}) {
  const card = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fonts, setFonts] = useState<Awaited<ReturnType<typeof loadWrappedFonts>> | null>(null);
  const [show, setShow] = useState({ place: true, days: true, roast: true });
  // The image remembers which chip choice it was drawn for, so Share waits for the redraw after a chip tap.
  const [made, setMade] = useState<{ file: File; show: typeof show } | null>(null);
  const file = made?.show === show ? made.file : null;
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    if (card.current) void loadWrappedFonts(card.current).then((f) => live && setFonts(f));
    return () => {
      live = false;
    };
  }, []);

  const { race, you, period } = data;
  // A place only means something in a race of two or more.
  const place = race ? you.place : null;

  // Redrawn on every change; the file is made ahead of the tap, because iOS only shares from inside it.
  useEffect(() => {
    const target = canvas.current;
    const ctx = target?.getContext("2d");
    if (!target || !ctx || !fonts) return;
    const viewerId = race?.runners.find((r) => r.isYou)?.userId ?? "";
    const text = roast ? roastText(roast, period) : null;
    drawWrapped(ctx, {
      place,
      of: race?.runners.length ?? 0,
      weeks: period.weeks.length,
      leadChanges: race?.leadChanges ?? 0,
      dots: race ? shareDots(buildRace(race.runners.map((r) => ({ userId: r.userId, name: r.displayName, weekly: r.weekly }))), viewerId) : [],
      totalDays: you.total,
      roast: text ? { big: text.big, unit: text.share.unit, line: text.share.line } : null,
      show,
      fonts,
    });
    let live = true;
    const id = setTimeout(() => {
      exportWrapped(target).then(
        (image) => live && setMade({ file: image, show }),
        () => live && setMessage(WRAPPED_SHARE_COPY.imageError),
      );
    }, 100);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [fonts, show, race, you.total, place, period, roast]);

  const share = () => {
    if (!file) return;
    setMessage(null);
    if (!canShare(file)) {
      download(file);
      setMessage(SHARE_HINT);
      return;
    }
    navigator.share({ files: [file], title: WRAPPED_COPY.pageTitle }).catch((err: unknown) => {
      // Closing the share sheet is not an error.
      if (err instanceof Error && err.name === "AbortError") return;
      download(file);
      setMessage(WRAPPED_SHARE_COPY.failed);
    });
  };

  const chips = [
    { key: "place", label: WRAPPED_SHARE_COPY.chipPlace, offered: place !== null },
    { key: "days", label: WRAPPED_SHARE_COPY.chipDays, offered: true },
    { key: "roast", label: WRAPPED_SHARE_COPY.chipRoast, offered: roast !== null },
  ] as const;

  return (
    <div ref={card} className="flex h-full flex-col gap-2 px-4 pb-2">
      <h2 className="font-[family-name:var(--font-plex-sans-display)] text-2xl font-bold">{WRAPPED_SHARE_COPY.title}</h2>
      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvas}
          width={SHARE_W}
          height={SHARE_H}
          role="img"
          aria-label={WRAPPED_SHARE_COPY.preview}
          className="absolute inset-0 m-auto aspect-[9/16] h-full max-w-full rounded-lg border border-line object-contain"
        />
      </div>
      <div role="group" aria-label={WRAPPED_SHARE_COPY.show} className="flex flex-wrap justify-center gap-2">
        {chips
          .filter((chip) => chip.offered)
          .map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-pressed={show[chip.key]}
              onClick={() => setShow((s) => ({ ...s, [chip.key]: !s[chip.key] }))}
              className={chipClass(show[chip.key], true)}
            >
              {chip.label}
            </button>
          ))}
      </div>
      <p role="status" className="text-center text-sm text-muted empty:hidden">
        {message}
      </p>
      <button type="button" disabled={!file} onClick={share} className={buttonClass}>
        <Share2 aria-hidden size={18} strokeWidth={1.75} />
        {WRAPPED_SHARE_COPY.share}
      </button>
      {onTurnRoastsOn ? (
        <button type="button" onClick={onTurnRoastsOn} className={`${linkClass} inline-flex min-h-11 items-center self-center text-sm`}>
          {ROAST_COPY.turnOn}
        </button>
      ) : null}
    </div>
  );
}
