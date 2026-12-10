"use client";

import "./globals.css";
import { ERROR_COPY } from "@/lib/plain";
import { buttonClass } from "@/components/form-bits";

/** The root layout itself failed. This replaces the whole document, so it brings its own html, body and styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-paper text-ink">
        <title>SquadFit</title>
        <main role="alert" className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3 px-4 py-10">
          <h1 className="text-lg font-semibold">{ERROR_COPY.title}</h1>
          <p className="text-sm text-ink-2">{ERROR_COPY.body}</p>
          <button type="button" onClick={() => retry()} className={buttonClass}>
            {ERROR_COPY.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
