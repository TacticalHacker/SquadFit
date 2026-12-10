"use client";

import Link from "next/link";
import { RotateCw } from "lucide-react";
import { ERROR_COPY } from "@/lib/plain";
import { buttonClass, linkClass } from "@/components/form-bits";

/**
 * A page inside the app failed to load or render (most often: no signal in the gym). The header and tab bar stay,
 * because this boundary sits under the app layout. Unsaved sets live in this browser's drafts, so say they are safe.
 */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section role="alert" className="flex flex-col items-start gap-3 py-6">
      <h1 className="text-lg font-semibold">{ERROR_COPY.title}</h1>
      <p className="text-sm text-ink-2">{ERROR_COPY.body}</p>
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => retry()} className={buttonClass}>
          <RotateCw aria-hidden size={16} strokeWidth={1.75} />
          {ERROR_COPY.retry}
        </button>
        <Link href="/workouts/gym" className={`text-sm ${linkClass}`}>
          {ERROR_COPY.gym}
        </Link>
      </div>
    </section>
  );
}
