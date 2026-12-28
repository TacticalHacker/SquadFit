"use client";

import { useMemberColors } from "./member-colors";

/**
 * Feature 045 (Squad mockup): a short upright bar in a friend's own colour, so a feed card shows whose it is at a
 * glance. Grey for anyone outside the page's roster (hidden members never get a colour).
 */
export function MemberMark({ userId }: { userId: string }) {
  const fill = useMemberColors().fillClass(userId) ?? "bg-raid-others-2";
  return <span aria-hidden className={`block h-9 w-2.5 shrink-0 rounded-full ${fill}`} />;
}
