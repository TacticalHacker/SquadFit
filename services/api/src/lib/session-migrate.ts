import { SQUAD_ID } from "@calci/shared";
import type { SquadRepo } from "./squad-repo";

/**
 * Feature 026 (research R12): fold one member's old PR feed cards into that day's session card. Each reaction moves to
 * the `day#<date>` item (idempotent: a reactor who reacted to both keeps one), then the PR card is deleted. Safe to
 * re-run. Returns counts only; never logs names or reactions.
 */
export async function migrateMemberSessions(userId: string, squad: SquadRepo): Promise<{ prCards: number; reactions: number }> {
  let prCards = 0;
  let reactions = 0;
  for (const f of await squad.listMemberFeed(userId)) {
    if (f.kind !== "pr") continue;
    const date = f.eventDate;
    await squad.listDay(userId, SQUAD_ID, date, f.createdAt);
    for (const r of await squad.listReactors({ userId, eventId: f.eventId })) {
      await squad.addReaction({ userId, eventId: `day#${date}` }, r.type, r.reactorId, r.createdAt || f.createdAt);
      reactions++;
    }
    await squad.deleteFeed(userId, f.eventId);
    prCards++;
  }
  return { prCards, reactions };
}
