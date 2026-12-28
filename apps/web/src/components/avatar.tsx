"use client";

import { Crown } from "lucide-react";
import { initials } from "@calci/shared";
import { LEAGUE_COPY } from "@/lib/plain";
import { useIsChampion } from "./league-badges";
import { useMemberColors } from "./member-colors";

/** Photo when there is one, otherwise the user's initials (FR-013). Feature 026: last week's champion wears a crown. */
export function Avatar({
  displayName,
  avatarUrl,
  size = 40,
  userId,
}: {
  displayName: string;
  avatarUrl: string | null;
  size?: number;
  /** Pass the member's id so the league crown can show. */
  userId?: string;
}) {
  const champion = useIsChampion(userId);
  // Feature 045 (Squad mockup): with no photo, a friend's initials sit on their own colour wherever the page has a
  // roster (hidden members are never on it, so they keep the neutral face).
  const fill = useMemberColors().fillClass(userId ?? "");
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  const face = avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- short-lived presigned S3 URL; next/image can't optimise it
    <img src={avatarUrl} alt="" width={size} height={size} style={style} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden="true" style={style} className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${fill ? `${fill} font-extrabold text-paper` : "bg-accent-soft text-accent"}`}>
      {initials(displayName)}
    </span>
  );
  if (!champion) return face;
  const icon = Math.max(12, Math.round(size * 0.42));
  return (
    <span className="relative inline-flex shrink-0">
      {face}
      <span
        title={LEAGUE_COPY.champion}
        className="absolute -right-1 -top-1.5 grid place-items-center rounded-full border border-line bg-surface text-accent"
        style={{ width: icon + 4, height: icon + 4 }}
      >
        <Crown aria-hidden size={icon - 2} strokeWidth={1.75} />
        <span className="sr-only">{LEAGUE_COPY.champion}</span>
      </span>
    </span>
  );
}
