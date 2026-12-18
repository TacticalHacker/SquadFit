"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { buttonClass, cardClass } from "@/components/form-bits";
import { WRAPPED_COPY } from "@/lib/plain";
import { useWrappedSeen } from "@/lib/wrapped-flags";

const press = "transition-colors duration-150 active:bg-press active:duration-0";

/** Feature 038: first on /squad while Wrapped is open. Once opened on this phone it folds to a replay row. */
export function WrappedCard({ username }: { username: string }) {
  // The server renders the small row, so only a member who hasn't opened it sees it grow into the full card.
  const seen = useWrappedSeen(username, true);

  if (seen) {
    return (
      <Link href="/wrapped" className={`${cardClass} ${press} flex min-h-11 items-center justify-between gap-2 px-4 text-sm font-medium`}>
        {WRAPPED_COPY.replay}
        <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="text-muted" />
      </Link>
    );
  }
  return (
    <Link href="/wrapped" className={`${cardClass} ${press} flex flex-col gap-3 p-4`}>
      <span>
        <span className="block text-lg font-semibold">{WRAPPED_COPY.ready}</span>
        <span className="block text-sm text-muted">{WRAPPED_COPY.readySub}</span>
      </span>
      <span className={`${buttonClass} self-start`}>{WRAPPED_COPY.open}</span>
    </Link>
  );
}
