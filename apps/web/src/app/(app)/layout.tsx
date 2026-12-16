import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Bell, Settings, Sparkle, TreePine } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { BrandLoader, Logo } from "@/components/brand";
import { chromeButtonClass } from "@/components/form-bits";
import { LeagueBadgesProvider } from "@/components/league-badges";
import { BottomNav, NavLinks } from "@/components/nav-links";
import { SeasonLights } from "@/components/season-lights";
import { SeasonSnow, SnowToggle } from "@/components/season-snow";
import { NOTIFY_COPY, badgeCount } from "@/lib/plain";
import { getMe, requireProfile } from "@/server/session";
import { localDate, seasonFor, type OwnProfile, type SeasonPhase } from "@calci/shared";

/** Header avatar: opens the member's own squad profile (history, PRs, timeline). */
function ProfileLink({ userId, profile }: { userId: string; profile: OwnProfile }) {
  const avatar = <Avatar displayName={profile.displayName} avatarUrl={profile.avatarUrl} userId={userId || undefined} size={32} />;
  if (!userId) return avatar;
  return (
    <Link href={`/squad/${userId}`} aria-label="Your profile" className="flex min-h-11 min-w-11 items-center justify-center rounded-full">
      {avatar}
    </Link>
  );
}

/** Feature 022: reactions to your items; the badge is the unread count from GET /me. */
function NotificationsLink({ unread }: { unread: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={NOTIFY_COPY.bell(unread)}
      className={`relative ${chromeButtonClass}`}
    >
      <Bell aria-hidden size={20} strokeWidth={1.75} />
      {unread > 0 ? (
        <span aria-hidden className="absolute right-1 top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 tabular-nums text-paper">
          {badgeCount(unread)}
        </span>
      ) : null}
    </Link>
  );
}

/** Settings moved out of the tab row to keep the header short; Sign out lives on the Settings page. */
function SettingsLink() {
  return (
    <Link href="/settings" aria-label="Settings" className={chromeButtonClass}>
      <Settings aria-hidden size={20} strokeWidth={1.75} />
    </Link>
  );
}

const headerClass = "relative border-b border-line bg-paper";
const headerRowClass = "mx-auto flex max-w-2xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4";
// Phones: room under the content for the bottom tab bar.
const contentClass = "mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:py-8";

/** Feature 032: the season's mark after the wordmark is a tree until Boxing Day, then a sparkle. */
function Wordmark({ phase = null }: { phase?: SeasonPhase | null }) {
  const Mark = phase === "christmas" ? TreePine : phase === "new_year" ? Sparkle : null;
  return (
    <Link href="/workouts/gym" className="inline-flex h-7 items-center gap-1">
      <Logo />
      {Mark ? <Mark aria-hidden size={16} strokeWidth={1.75} className="text-accent" /> : null}
    </Link>
  );
}

/** The header's shape while the session loads, so nothing moves when the real one arrives. */
function ShellSkeleton() {
  const slots = (
    <>
      <span className="min-h-11 min-w-11" />
      <span className="min-h-11 min-w-11" />
      <span className="flex min-h-11 min-w-11 items-center justify-center">
        <span className="size-8 rounded-full bg-surface-1" />
      </span>
    </>
  );
  return (
    <>
      <header className={headerClass}>
        <div className={headerRowClass}>
          <div className="flex items-center justify-between gap-3">
            <Wordmark />
            <span className="-mr-1.5 flex items-center gap-1 sm:hidden">{slots}</span>
          </div>
          <nav aria-label="Main" className="hidden sm:block">
            <NavLinks />
          </nav>
          <span className="-mr-1.5 ml-auto hidden items-center gap-1 sm:flex">{slots}</span>
        </div>
      </header>
      <div aria-busy="true" className={contentClass}>
        <BrandLoader />
      </div>
      <BottomNav />
    </>
  );
}

/** The session is read inside <Suspense>, never at the top level of the layout (Cache Components). */
async function Shell({ children }: { children: ReactNode }) {
  const { userId, profile } = await requireProfile();
  const { unreadNotifications, league } = await getMe();
  // The member's own date (never UTC) decides the season.
  const today = localDate(new Date(), profile.timezone);
  const season = seasonFor(today);
  return (
    <LeagueBadgesProvider value={league}>
      <header className={headerClass}>
        <div className={headerRowClass}>
          <div className="flex items-center justify-between gap-3">
            <Wordmark phase={season.phase} />
            <span className="-mr-1.5 flex items-center gap-1 sm:hidden">
              {season.phase ? <SnowToggle /> : null}
              <NotificationsLink unread={unreadNotifications} />
              <SettingsLink />
              <ProfileLink userId={userId} profile={profile} />
            </span>
          </div>
          <nav aria-label="Main" className="hidden sm:block">
            <NavLinks />
          </nav>
          <span className="-mr-1.5 ml-auto hidden items-center gap-1 sm:flex">
            {season.phase ? <SnowToggle /> : null}
            <NotificationsLink unread={unreadNotifications} />
            <SettingsLink />
            <ProfileLink userId={userId} profile={profile} />
          </span>
        </div>
        {season.phase ? <SeasonLights /> : null}
      </header>
      {season.phase ? <SeasonSnow /> : null}
      <div className={contentClass}>{children}</div>
      <BottomNav />
    </LeagueBadgesProvider>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
