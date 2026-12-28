"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Dumbbell, UserRound, Users, Utensils, type LucideIcon } from "lucide-react";

type Tab = "workouts" | "food" | "squad" | "you";

const LINKS: readonly { tab: Tab; href: string; label: string; icon: LucideIcon }[] = [
  // Opens the Gym tab by default; stays highlighted on every /workouts page.
  { tab: "workouts", href: "/workouts/gym", label: "Workouts", icon: Dumbbell },
  { tab: "food", href: "/food", label: "Food", icon: Utensils },
  { tab: "squad", href: "/squad", label: "Squad", icon: Users },
  // Feature 045: your own profile (via /you) and Settings.
  { tab: "you", href: "/you", label: "You", icon: UserRound },
];

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * Which tab a path belongs to. Your own profile (`/squad/<your id>`) and Settings are You; every other /squad page is
 * Squad. `youId` is null while the session loads, so your profile then reads as Squad until it arrives.
 */
class TabMatcher {
  constructor(private readonly youId: string | null) {}

  activeTab(pathname: string): Tab | null {
    if (under(pathname, "/workouts")) return "workouts";
    if (under(pathname, "/food")) return "food";
    if (under(pathname, "/you") || under(pathname, "/settings")) return "you";
    if (this.youId && under(pathname, `/squad/${this.youId}`)) return "you";
    if (under(pathname, "/squad")) return "squad";
    return null;
  }
}

/**
 * The path isn't known while a dynamic route is prerendered (the loading header draws these tabs then),
 * so both navs show with no tab active until it is.
 */
type TabsProps = { active: Tab | null };

function WithPathname({ tabs: Tabs, matcher }: { tabs: (props: TabsProps) => React.ReactNode; matcher: TabMatcher }) {
  return <Tabs active={matcher.activeTab(usePathname())} />;
}

const withPathname = (tabs: (props: TabsProps) => React.ReactNode, youId: string | null) => (
  <Suspense fallback={tabs({ active: null })}>
    <WithPathname tabs={tabs} matcher={new TabMatcher(youId)} />
  </Suspense>
);

/** Tab-style links in the header (wider screens). `youId`: your user id, so your own profile lights up You. */
export function NavLinks({ youId = null }: { youId?: string | null }) {
  return withPathname(HeaderTabs, youId);
}

/** Phones: the same four tabs fixed at the bottom, in thumb reach. */
export function BottomNav({ youId = null }: { youId?: string | null }) {
  return withPathname(BottomTabs, youId);
}

function HeaderTabs({ active: current }: TabsProps) {
  return (
    <ul className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
      {LINKS.map((l) => {
        const active = current === l.tab;
        return (
          <li key={l.href} className="shrink-0">
            <Link
              href={l.href}
              {...(active ? { "aria-current": "page" as const } : {})}
              className={`flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors duration-150 ${
                active ? "border-accent-fill text-accent" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function BottomTabs({ active: current }: TabsProps) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] sm:hidden">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {LINKS.map(({ tab, href, label, icon: Icon }) => {
          const active = current === tab;
          return (
            <li key={href}>
              <Link
                href={href}
                {...(active ? { "aria-current": "page" as const } : {})}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs transition-colors duration-150 active:bg-press active:duration-0 ${
                  active ? "font-semibold text-ink" : "font-medium text-muted"
                }`}
              >
                {/* Feature 045: the active tab's icon sits on a lime pill (lime = "you are here / tap"). */}
                <span
                  className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-150 ${
                    active ? "bg-accent-fill text-on-accent-fill" : ""
                  }`}
                >
                  <Icon aria-hidden size={20} strokeWidth={1.75} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
