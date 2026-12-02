import { browserStorage } from "./gym-draft";

/**
 * Feature 025: the "Yesterday: 3 sets not ticked · Review" line shows once per device and day. Guarded like the
 * gym drafts: blocked storage just means the line can show again.
 */
const PREFIX = "sf:draftreview:v1:";
const CHANGE_EVENT = "sf:draftreview-change";

export const reviewKey = (username: string, date: string) => `${PREFIX}${username}:${date}`;

export function subscribeReview(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function reviewSeen(username: string, date: string): boolean {
  try {
    return browserStorage()?.getItem(reviewKey(username, date)) === "1";
  } catch {
    return false;
  }
}

export function markReviewSeen(username: string, date: string): void {
  try {
    browserStorage()?.setItem(reviewKey(username, date), "1");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // quota or private mode: best effort
  }
}
