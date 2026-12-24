"use client";

import { FOCUS_AREAS, INTENSITIES, type Focus, type Intensity } from "@calci/shared";
import { CLASS_COPY, FOCUS_LABEL, INTENSITY_LABEL } from "@/lib/plain";
import { chipClass, segmentClass, segmentGroupClass } from "./form-bits";

/** Intensity (one of three) and focus (any of four), shared by the voice sheet and a logged class row. */
export function ClassFields({
  intensity,
  focus,
  disabled = false,
  tabbable = true,
  onIntensity,
  onFocus,
}: {
  intensity: Intensity;
  focus: readonly Focus[];
  disabled?: boolean;
  tabbable?: boolean;
  onIntensity: (i: Intensity) => void;
  onFocus: (f: Focus[]) => void;
}) {
  const toggle = (f: Focus) => onFocus(FOCUS_AREAS.filter((x) => (x === f ? !focus.includes(x) : focus.includes(x))));
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={CLASS_COPY.intensity} className={`grid-cols-3 ${segmentGroupClass}`}>
        {INTENSITIES.map((i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-pressed={intensity === i}
            tabIndex={tabbable ? 0 : -1}
            onClick={() => onIntensity(i)}
            className={segmentClass(intensity === i)}
          >
            {INTENSITY_LABEL[i]}
          </button>
        ))}
      </div>
      <div role="group" aria-label={CLASS_COPY.focus} className="flex flex-wrap gap-2">
        {FOCUS_AREAS.map((f) => (
          <button
            key={f}
            type="button"
            disabled={disabled}
            aria-pressed={focus.includes(f)}
            tabIndex={tabbable ? 0 : -1}
            onClick={() => toggle(f)}
            className={chipClass(focus.includes(f), true)}
          >
            {FOCUS_LABEL[f]}
          </button>
        ))}
      </div>
    </div>
  );
}
