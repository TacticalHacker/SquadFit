"use client";

import { Search, X } from "lucide-react";

/**
 * Slim 36 px search across every group (FR-004), inside a 44 px tap row. 16 px text so iOS never zooms.
 * Feature 036: it opens from the round search button beside the muscle tabs; `onClose` clears it and folds it away.
 */
export function ExerciseSearch({ value, onChange, onClose }: { value: string; onChange: (v: string) => void; onClose?: () => void }) {
  return (
    <div className="relative py-1">
      <Search
        aria-hidden="true"
        size={18}
        strokeWidth={1.75}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search exercises"
        aria-label="Search exercises"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={onClose !== undefined}
        className="h-9 w-full rounded-md bg-surface-1 pr-11 pl-10 text-base text-ink transition-colors duration-150 placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
      />
      {value || onClose ? (
        <button
          type="button"
          onClick={() => (onClose ? onClose() : onChange(""))}
          aria-label={onClose ? "Close search" : "Clear search"}
          className="absolute top-0 right-0 grid min-h-11 min-w-11 touch-manipulation place-items-center rounded-md text-muted hover:text-ink"
        >
          <X aria-hidden size={18} strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}
