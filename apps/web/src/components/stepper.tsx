"use client";

import { useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { commitTyped } from "@calci/shared";
import { iconButtonClass } from "./form-bits";

/** 44 × 44 px thumb targets with no double-tap zoom delay (FR-007). */
export const stepButtonClass = iconButtonClass;

/** `[−] value [+]`. The value slot is usually a NumberField so it can be typed (FR-011). */
export function Stepper({
  label,
  onDec,
  onInc,
  decDisabled,
  incDisabled,
  tight = false,
  size = "md",
  children,
}: {
  /** e.g. "set 2 weight": used in the buttons' accessible names. */
  label: string;
  onDec: () => void;
  onInc: () => void;
  decDisabled?: boolean;
  incDisabled?: boolean;
  /** Set rows: 2 px between the buttons and the value so a row fits a 360 px phone. */
  tight?: boolean;
  /** "lg": the set being logged (feature 033), full width with 56 px buttons (feature 045), readable at arm's length. */
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const lg = size === "lg";
  const button = lg ? `${stepButtonClass} min-h-14 min-w-14` : stepButtonClass;
  const icon = lg ? 24 : 18;
  return (
    <div className={`flex items-center ${lg ? "w-full gap-2" : tight ? "gap-0.5" : "gap-1"}`}>
      <button type="button" className={button} onClick={onDec} disabled={decDisabled} aria-label={`Decrease ${label}`}>
        <Minus aria-hidden size={icon} strokeWidth={1.75} />
      </button>
      {children}
      <button type="button" className={button} onClick={onInc} disabled={incDisabled} aria-label={`Increase ${label}`}>
        <Plus aria-hidden size={icon} strokeWidth={1.75} />
      </button>
    </div>
  );
}

/**
 * Shows a number; tap it to type a new one (FR-008, FR-011). 16 px text so iOS Safari never zooms on focus;
 * a decimal keypad for weight and a whole-number keypad for reps and minutes. Invalid input is reported
 * through `onError` and the previous value is kept (US2-6).
 */
export function NumberField({
  value,
  display,
  field,
  label,
  disabled,
  widthClass = "w-12",
  unset = false,
  big = false,
  unit,
  onCommit,
  onError,
}: {
  value: number;
  display: string;
  field: "weight" | "reps" | "minutes" | "incline" | "speed" | "distance";
  label: string;
  disabled?: boolean;
  widthClass?: string;
  /** No value logged yet: `value` is only the suggested start, so confirming it still commits. */
  unset?: boolean;
  /** The set being logged (feature 033): large digits that fill the stepper, with the unit beside them. */
  big?: boolean;
  /** Shown after the number in big mode ("kg", "reps"). */
  unit?: string;
  onCommit: (value: number) => void;
  onError: (message: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  const commit = () => {
    setEditing(false);
    if (text.trim() === "" || (!unset && text.trim() === String(value))) return;
    const r = commitTyped(field, text);
    if (r.ok) {
      onError(null);
      onCommit(r.value);
    } else {
      onError(r.message);
    }
  };

  if (editing && !disabled) {
    return (
      <input
        type="text"
        inputMode={field === "reps" || field === "minutes" ? "numeric" : "decimal"}
        enterKeyHint="done"
        autoComplete="off"
        aria-label={label}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => {
          e.currentTarget.select();
          // Keep the field visible above the on-screen keyboard.
          const el = e.currentTarget;
          setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.preventDefault();
            setEditing(false);
          }
        }}
        className={`${widthClass} ${big ? "num min-h-14 text-4xl" : "min-h-11 font-mono text-base font-medium"} rounded-md border border-accent bg-surface px-1 text-center shadow-[var(--focus-ring)] outline-none`}
      />
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setText(String(value));
        setEditing(true);
      }}
      aria-label={`${label}: ${display}. Tap to type`}
      className={`${widthClass} ${big ? "flex min-h-14 items-baseline justify-center gap-1" : "min-h-11 text-center font-mono text-base font-medium"} touch-manipulation rounded-md transition-colors duration-150 hover:bg-surface-2 active:bg-press active:duration-0 disabled:hover:bg-transparent`}
    >
      {big ? (
        <>
          {/* Feature 045: Barlow Condensed, so "102.5" stays one line at 48 px on a 360 px phone. */}
          <span className="num text-5xl leading-14 text-ink">{display}</span>
          {unit ? <span className="font-sans text-sm font-medium text-muted">{unit}</span> : null}
        </>
      ) : (
        display
      )}
    </button>
  );
}
