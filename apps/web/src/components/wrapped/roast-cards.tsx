"use client";

import { Check } from "lucide-react";
import type { WrappedResponse, WrappedRoast } from "@calci/shared";
import { buttonClass, linkClass, secondaryButtonClass } from "@/components/form-bits";
import { ROAST_COPY, roastProgress, roastText } from "@/lib/plain";

/** Feature 045: big numbers and lines in the chalkboard display face. */
const big = "font-display font-extrabold";
/** Display numbers at 72–144 px: smaller for "14 of 18" or "11:48 PM" so they fit a 360 px screen (Barlow is narrow). */
const bigSize = (value: string) => (value.length <= 3 ? "text-[9rem]" : value.length <= 5 ? "text-[6.5rem]" : "text-[4.5rem]");

const turnOffClass = `${linkClass} inline-flex min-h-11 items-center self-center text-sm`;

export function RoastOptIn({ onRoast, onSkip }: { onRoast: () => void; onSkip: () => void }) {
  return (
    <div className="flex h-full flex-col gap-4 px-6 pb-4">
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
        <span aria-hidden className="self-start rounded-lg rounded-bl-none border-2 border-accent px-3 py-1 font-display text-3xl font-extrabold text-accent uppercase">
          {ROAST_COPY.bubble}
        </span>
        <h2 className={`${big} text-[2.5rem] leading-[0.95] uppercase`}>{ROAST_COPY.optInTitle}</h2>
        <p className="text-ink-2">{ROAST_COPY.optInBody}</p>
        <ul className="flex flex-col gap-2 text-sm">
          {ROAST_COPY.promises.map((promise) => (
            <li key={promise} className="flex items-center gap-2">
              <Check aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-success" />
              {promise}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={onRoast} className={buttonClass}>
          {ROAST_COPY.roastMe}
        </button>
        <button type="button" onClick={onSkip} className={secondaryButtonClass}>
          {ROAST_COPY.skip}
        </button>
      </div>
    </div>
  );
}

export function RoastCard({
  roast,
  number,
  total,
  period,
  onShare,
  onNext,
  onTurnOff,
}: {
  roast: WrappedRoast;
  number: number;
  total: number;
  period: WrappedResponse["period"];
  onShare: () => void;
  onNext: () => void;
  onTurnOff: () => void;
}) {
  const text = roastText(roast, period);
  return (
    <div className="flex h-full flex-col gap-3 px-6 pb-2">
      <p className="self-start rounded-full border border-accent bg-accent-soft px-3 py-0.5 text-xs font-semibold text-accent uppercase">
        {roastProgress(number, total)}
      </p>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
        <p className={`num ${bigSize(text.big)} text-accent`}>{text.big}</p>
        <p className="text-xl font-semibold">{text.unit}</p>
        {text.sub ? <p className="text-muted">{text.sub}</p> : null}
        <hr className="my-1 border-line" />
        <p className={`${big} text-[1.75rem] leading-[1.05] uppercase`}>{text.line}</p>
        <p className="text-xs text-muted">{text.basedOn}</p>
      </div>
      <div className="flex flex-col gap-1">
        <button type="button" onClick={onTurnOff} className={turnOffClass}>
          {ROAST_COPY.turnOff}
        </button>
        <button type="button" onClick={onShare} className={secondaryButtonClass}>
          {ROAST_COPY.share}
        </button>
        <button type="button" onClick={onNext} className={buttonClass}>
          {number < total ? ROAST_COPY.next : ROAST_COPY.wrapUp}
        </button>
      </div>
    </div>
  );
}

export function NothingToRoast({ onNext, onTurnOff }: { onNext: () => void; onTurnOff: () => void }) {
  return (
    <div className="flex h-full flex-col gap-3 px-6 pb-2">
      <div className="flex min-h-0 flex-1 flex-col justify-center">
        <p className={`${big} text-[2.25rem] leading-[1.05] uppercase`}>{ROAST_COPY.nothing}</p>
      </div>
      <div className="flex flex-col gap-1">
        <button type="button" onClick={onTurnOff} className={turnOffClass}>
          {ROAST_COPY.turnOff}
        </button>
        <button type="button" onClick={onNext} className={buttonClass}>
          {ROAST_COPY.wrapUp}
        </button>
      </div>
    </div>
  );
}
