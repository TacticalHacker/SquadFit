"use client";

import { useState, useTransition } from "react";
import { KeyRound } from "lucide-react";
import { send } from "@/lib/send";
import { issueAiKey, revokeAiKey } from "@/server/actions/health";
import { CopyButton, CopyField } from "./copy-field";
import { buttonClass, dangerLinkClass, inputClass, noticeErrorClass, noticeWarnClass, secondaryButtonClass } from "./form-bits";

const UNSENT = "Couldn't reach SquadFit, so your key may or may not have changed. Reload this page to check.";

/** Settings → "Connect your AI" (feature 043). `keyCreated` is formatted on the server in the member's timezone. */
export function ConnectAiSection({ keyCreated, mcpUrl, musePrompt }: { keyCreated: string | null; mcpUrl: string; musePrompt: string }) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"replace" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hasKey = keyCreated !== null || revealed !== null;

  const issue = () =>
    start(async () => {
      setError(null);
      const r = await send(() => issueAiKey(), UNSENT);
      setConfirming(null);
      if (r.ok) setRevealed(r.key);
      else setError(r.error);
    });
  const revoke = () =>
    start(async () => {
      setError(null);
      const r = await send(() => revokeAiKey(), UNSENT);
      setConfirming(null);
      if (r.ok) setRevealed(null);
      else setError(r.error);
    });

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">Let your own AI assistant read your logs, add entries and sync your health data. It acts only as you.</p>

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">1. Your AI key</h3>
        {revealed ? (
          <div className="flex flex-col gap-2">
            <CopyField id="ai-key" label="AI key" value={revealed} />
            <p className={noticeWarnClass}>Save it now: this is the only time it&apos;s shown. Treat it like a password and never paste it in a chat.</p>
          </div>
        ) : keyCreated ? (
          <p className="text-sm text-muted">
            <KeyRound size={16} strokeWidth={1.75} aria-hidden className="mr-1.5 inline align-[-3px]" />
            Created {keyCreated}. If you saved this key, use the same one in Muse. It can&apos;t be shown again.
          </p>
        ) : (
          <p className="text-sm text-muted">No key yet. Create one to connect an AI app.</p>
        )}
        {error ? (
          <p role="alert" className={noticeErrorClass}>
            {error}
          </p>
        ) : null}
        {confirming ? (
          <div className="flex flex-col gap-3">
            <p role="alert" className={noticeWarnClass}>
              {confirming === "replace"
                ? "Your current key stops working at once. Every AI app that uses it, such as Claude or ChatGPT, disconnects until you give it the new key."
                : "Your key stops working at once, and every AI app that uses it disconnects."}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={confirming === "replace" ? issue : revoke} disabled={pending} className={secondaryButtonClass}>
                {confirming === "replace" ? "Replace key" : "Revoke key"}
              </button>
              <button type="button" onClick={() => setConfirming(null)} disabled={pending} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </div>
        ) : hasKey ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setConfirming("replace")} className={secondaryButtonClass}>
              Create a new key
            </button>
            <button type="button" onClick={() => setConfirming("revoke")} className={dangerLinkClass}>
              Revoke
            </button>
          </div>
        ) : (
          <div>
            <button type="button" onClick={issue} disabled={pending} className={buttonClass}>
              Create key
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">2. Connect Muse</h3>
        <p className="text-sm text-muted">
          Paste this prompt into Muse. It connects SquadFit and sets up a morning and evening sync. When Muse opens its secure page, enter your key
          there.
        </p>
        <textarea
          readOnly
          rows={5}
          aria-label="Muse prompt"
          value={musePrompt}
          className={`${inputClass} text-sm`}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div>
          <CopyButton text value={musePrompt} label="Copy Muse prompt" />
        </div>
        <CopyField id="mcp-url" label="MCP URL" value={mcpUrl} />
      </div>
    </div>
  );
}
