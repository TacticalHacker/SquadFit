"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/lib/copy-text";
import { iconButtonClass, inputClass, secondaryButtonClass } from "./form-bits";

/** An icon button, or a labelled one with `text`. If copying fails, the field beside it can still be selected by hand. */
export function CopyButton({ value, label, text = false }: { value: string; label: string; text?: boolean }) {
  const [copied, setCopied] = useState(false);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={copied ? "Copied" : label}
      className={text ? secondaryButtonClass : iconButtonClass}
      onClick={async () => {
        if (!(await copyText(value))) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden />
      {text ? (copied ? "Copied" : label) : null}
    </button>
  );
}

export function CopyField({ id, label, value }: { id: string; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex gap-2">
        <input id={id} readOnly value={value} className={`${inputClass} font-mono text-sm`} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton value={value} label={`Copy ${label}`} />
      </div>
    </div>
  );
}
