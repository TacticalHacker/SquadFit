"use client";

import Link from "next/link";
import { RotateCw, X } from "lucide-react";
import { buttonClass, chromeButtonClass } from "@/components/form-bits";
import { ERROR_COPY, WRAPPED_COPY } from "@/lib/plain";

/** /wrapped is outside the app layout, so it needs its own error screen (dark, like the story). */
export default function WrappedError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="theme-chalk-dark fixed inset-0 flex flex-col bg-paper px-4 pt-[env(safe-area-inset-top)] text-ink">
      <div className="flex justify-end pt-3">
        <Link href="/squad" aria-label={WRAPPED_COPY.close} className={`-mr-3 ${chromeButtonClass}`}>
          <X aria-hidden size={20} strokeWidth={1.75} />
        </Link>
      </div>
      <section role="alert" className="flex flex-1 flex-col items-start justify-center gap-3">
        <h1 className="text-lg font-semibold">{WRAPPED_COPY.errorTitle}</h1>
        <p className="text-sm text-ink-2">{WRAPPED_COPY.errorBody}</p>
        <button type="button" onClick={() => retry()} className={buttonClass}>
          <RotateCw aria-hidden size={16} strokeWidth={1.75} />
          {ERROR_COPY.retry}
        </button>
      </section>
    </main>
  );
}
