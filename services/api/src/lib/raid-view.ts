import {
  capKg,
  countedKg,
  localDate,
  raidDayTarget,
  raidToday,
  raidDaysLeft,
  raidPace,
  raidPct,
  raidSplit,
  raidStatus,
  raidTotal,
  type AdminRaid,
  type Raid,
  type RaidCard,
} from "@calci/shared";
import type { AvatarStore } from "./avatar-store";
import type { ProfileItem } from "./profile-repo";
import type { RaidContribution } from "./raid-repo";
import { visibleTo } from "./squad-view";
import { avatarUrl } from "./views";

export function adminRaid(r: Raid, now: Date): AdminRaid {
  return {
    raidId: r.raidId,
    name: r.name,
    tagline: r.tagline ?? null,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    targetKg: r.targetKg,
    filter: r.filter,
    capPct: r.capPct,
    lateJoiners: r.lateJoiners,
    showContributors: r.showContributors,
    stickerId: r.stickerId,
    draft: r.draft,
    status: raidStatus(r, now),
    totalKg: r.totalKg,
    wonAt: r.wonAt ?? null,
    cancelledAt: r.cancelledAt ?? null,
    cancelReason: r.cancelReason ?? null,
    updatedAt: r.updatedAt,
  };
}

/** Feature 023: counted kg a member added today (squad timezone), the cap applied from the end. */
export function memberTodayKg(c: Pick<RaidContribution, "rawKg" | "dayKg">, raid: Pick<Raid, "targetKg" | "capPct">, today: string): number {
  return raidToday([c], raid, today).todayKg;
}

/** Feature 023: the live raid's today figures (squad timezone): squad kg today, today's share and days left. */
export function raidTodayFigures(raid: Raid, contributions: readonly RaidContribution[], now: Date, timezone: string) {
  const today = localDate(now, timezone);
  const figures = raidToday(contributions, raid, today);
  return { today, ...figures, ...raidDayTarget(raid, figures, today, timezone) };
}

/**
 * Feature 023: visible members who may contribute (late joiners only when allowed) and have no counted set yet.
 * A count only, never names (constitution VI 2.9.0).
 */
export function stillToContribute(raid: Raid, contributions: readonly RaidContribution[], profiles: Iterable<ProfileItem>, viewerId: string): number {
  const counted = new Set(contributions.filter((c) => c.setCount > 0).map((c) => c.userId));
  let n = 0;
  for (const p of profiles) {
    if (!visibleTo(p, viewerId) || counted.has(p.userId)) continue;
    if (!raid.lateJoiners && Date.parse(p.createdAt) > Date.parse(raid.startsAt)) continue;
    n++;
  }
  return n;
}

/**
 * The Squad tab card (FR-021–FR-023, FR-029). With "Show contributors" on, visible members appear as split-bar
 * segments (name, avatar, counted kg, sessions; first-contributed order); hidden members only as one "others" kg.
 * %, raw kg and "capped" are the viewer's own.
 */
export async function buildRaidCard(args: {
  raid: Raid;
  contributions: readonly RaidContribution[];
  viewerId: string;
  profiles: ReadonlyMap<string, ProfileItem>;
  avatars: AvatarStore;
  now: Date;
  hasSticker: boolean;
  /** The squad timezone (raid days and "today"). */
  timezone: string;
}): Promise<RaidCard> {
  const { raid, contributions, viewerId, now } = args;
  const status = raidStatus(raid, now);
  const live = status === "live";
  const todayFigures = live ? raidTodayFigures(raid, contributions, now, args.timezone) : null;
  const total = raidTotal(contributions.map((c) => c.rawKg), raid);
  const own = contributions.find((c) => c.userId === viewerId);
  const ownKg = countedKg(own?.rawKg ?? 0, raid);

  let split: RaidCard["split"] = null;
  if (raid.showContributors) {
    // A member who left the squad (no profile) keeps their kg, unnamed, like a hidden member.
    const { members, othersKg } = raidSplit(contributions, raid, (id) => {
      const p = args.profiles.get(id);
      return p !== undefined && (id === viewerId || visibleTo(p, viewerId));
    });
    const segments = await Promise.all(
      members.map(async ({ contribution: c, kg }) => {
        const p = args.profiles.get(c.userId)!;
        const todayKg = todayFigures ? memberTodayKg(c, raid, todayFigures.today) : 0;
        return { userId: p.userId, displayName: p.displayName, avatarUrl: await avatarUrl(p, args.avatars), kg, sessions: c.sessions, isYou: c.userId === viewerId, todayKg };
      }),
    );
    split = { segments, othersKg };
  }

  return {
    raidId: raid.raidId,
    name: raid.name,
    tagline: raid.tagline ?? null,
    status: status === "draft" ? "scheduled" : status,
    startsAt: raid.startsAt,
    endsAt: raid.endsAt,
    targetKg: raid.targetKg,
    totalKg: total,
    pct: raidPct(total, raid.targetKg),
    pace: raidPace(raid, now),
    daysLeft: raidDaysLeft(raid, now),
    cancelReason: raid.cancelReason ?? null,
    you: { kg: ownKg, rawKg: own?.rawKg ?? 0, pct: raidPct(ownKg, raid.targetKg), capped: (own?.rawKg ?? 0) > capKg(raid), sticker: args.hasSticker },
    split,
    stillToContribute: raid.showContributors && live ? stillToContribute(raid, contributions, args.profiles.values(), viewerId) : null,
    today: todayFigures ? { kg: todayFigures.todayKg, targetKg: todayFigures.targetKg, done: todayFigures.done, daysLeft: todayFigures.daysLeft } : null,
  };
}
