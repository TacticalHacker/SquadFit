"use client";

/*
 * Feature 041: the browser's Web Speech API (Chrome, Safari 14.5+ incl. iOS). Audio is handled by the browser's own
 * engine; only the transcript reaches the page, and nothing is sent to SquadFit until the member taps Save.
 */

export type SpeechError = "mic-off" | "no-speech" | "other";

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = () => ctor() !== null;

/** Starts listening; `onText` gets the running transcript. Returns a stop function. */
export function listen(handlers: { onText: (text: string) => void; onError: (e: SpeechError) => void; onEnd: () => void }): () => void {
  const Ctor = ctor();
  if (!Ctor) {
    handlers.onError("other");
    handlers.onEnd();
    return () => {};
  }
  const rec = new Ctor();
  // The parser reads English; use the member's English variant when they have one.
  rec.lang = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("en") ? navigator.language : "en-US";
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    let text = "";
    for (let i = 0; i < e.results.length; i++) text += e.results[i]?.[0]?.transcript ?? "";
    handlers.onText(text.trim());
  };
  rec.onerror = (e) => handlers.onError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "mic-off" : e.error === "no-speech" ? "no-speech" : "other");
  rec.onend = handlers.onEnd;
  try {
    rec.start();
  } catch {
    handlers.onError("other");
    handlers.onEnd();
  }
  return () => {
    try {
      rec.stop();
    } catch {
      // Already stopped.
    }
  };
}
