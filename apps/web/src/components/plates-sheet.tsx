"use client";

import { useState } from "react";
import { GYM_MAX_WEIGHT } from "@calci/shared";
import { PLATES_COPY, kg } from "@/lib/plain";
import { BottomSheet, SheetClose } from "./bottom-sheet";
import { buttonClass, chipClass, secondaryButtonClass } from "./form-bits";

const BARS = [20, 15, 10] as const;
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
const BAR_KEY = "sf:barweight:v1";

function storedBar(): number {
  try {
    const n = Number(window.localStorage.getItem(BAR_KEY));
    return (BARS as readonly number[]).includes(n) ? n : 20;
  } catch {
    return 20;
  }
}

/** Feature 029 (FR-007): bar weight plus plates per side → the total to log. The bar is remembered on this device. */
export function PlatesSheet({ onUse, onClose }: { onUse: (totalKg: number) => void; onClose: () => void }) {
  const [bar, setBar] = useState(storedBar);
  const [side, setSide] = useState<number[]>([]);
  const total = Math.min(GYM_MAX_WEIGHT, Math.round((bar + 2 * side.reduce((a, b) => a + b, 0)) * 2) / 2);

  const pickBar = (n: number) => {
    setBar(n);
    try {
      window.localStorage.setItem(BAR_KEY, String(n));
    } catch {
      // private mode: the bar just isn't remembered
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      label={PLATES_COPY.title}
      header={
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{PLATES_COPY.title}</h2>
          <SheetClose />
        </div>
      }
      footer={
        <button
          type="button"
          onClick={() => {
            onUse(total);
            onClose();
          }}
          className={`min-h-12 w-full touch-manipulation text-base ${buttonClass}`}
        >
          {PLATES_COPY.use(total)}
        </button>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{PLATES_COPY.bar}</legend>
          <div className="flex flex-wrap gap-2">
            {BARS.map((n) => (
              <button key={n} type="button" aria-pressed={n === bar} onClick={() => pickBar(n)} className={chipClass(n === bar)}>
                {kg(n)}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{PLATES_COPY.perSide}</legend>
          <div className="flex flex-wrap gap-2">
            {PLATES.map((p) => (
              <button key={p} type="button" onClick={() => setSide((s) => [...s, p])} className={`touch-manipulation ${secondaryButtonClass}`}>
                +{p}
              </button>
            ))}
          </div>
          <div className="flex min-h-11 items-center justify-between gap-2 text-sm">
            <span className="min-w-0 text-muted tabular-nums">{side.length ? side.join(" + ") : PLATES_COPY.none}</span>
            {side.length ? (
              <button type="button" onClick={() => setSide([])} className="min-h-11 shrink-0 px-2 text-ink-2 underline underline-offset-4">
                {PLATES_COPY.clear}
              </button>
            ) : null}
          </div>
        </fieldset>
      </div>
    </BottomSheet>
  );
}
