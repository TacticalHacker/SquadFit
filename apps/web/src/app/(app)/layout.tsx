import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Bell, Settings } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { LeagueBadgesProvider } from "@/components/league-badges";
import { BottomNav, NavLinks } from "@/components/nav-links";
import { NOTIFY_COPY, badgeCount } from "@/lib/plain";
import { getMe, requireProfile } from "@/server/session";
import type { OwnProfile } from "@calci/shared";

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
      className="relative grid min-h-11 min-w-11 place-items-center rounded-md text-muted transition-colors duration-150 hover:text-ink active:bg-surface-2 active:duration-0"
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
    <Link
      href="/settings"
      aria-label="Settings"
      className="grid min-h-11 min-w-11 place-items-center rounded-md text-muted transition-colors duration-150 hover:text-ink active:bg-surface-2 active:duration-0"
    >
      <Settings aria-hidden size={20} strokeWidth={1.75} />
    </Link>
  );
}

/** The session is read inside <Suspense>, never at the top level of the layout (Cache Components). */
async function Shell({ children }: { children: ReactNode }) {
  const { userId, profile } = await requireProfile();
  const { unreadNotifications, league } = await getMe();
  return (
    <LeagueBadgesProvider value={league}>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex items-center justify-between gap-3">
            <Link href="/workouts/gym" className="text-lg font-semibold tracking-[-0.015em]">
              SquadFit
            </Link>
            <span className="-mr-1.5 flex items-center gap-1 sm:hidden">
              <NotificationsLink unread={unreadNotifications} />
              <SettingsLink />
              <ProfileLink userId={userId} profile={profile} />
            </span>
          </div>
          <nav aria-label="Main" className="hidden sm:block">
            <NavLinks />
          </nav>
          <span className="-mr-1.5 ml-auto hidden items-center gap-1 sm:flex">
            <NotificationsLink unread={unreadNotifications} />
            <SettingsLink />
            <ProfileLink userId={userId} profile={profile} />
          </span>
        </div>
      </header>
      {/* Phones: room under the content for the bottom tab bar. */}
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:py-8">{children}</div>
      <BottomNav />
    </LeagueBadgesProvider>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-4 text-sm text-muted">Loading…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
