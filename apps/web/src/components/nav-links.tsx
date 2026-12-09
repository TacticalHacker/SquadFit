"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dumbbell, Users, Utensils, type LucideIcon } from "lucide-react";

const LINKS: readonly { href: string; match: string; label: string; icon: LucideIcon }[] = [
  // Opens the Gym tab by default; stays highlighted on every /workouts page.
  { href: "/workouts/gym", match: "/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/food", match: "/food", label: "Food", icon: Utensils },
  { href: "/squad", match: "/squad", label: "Squad", icon: Users },
];

const isActive = (pathname: string, match: string) => pathname === match || pathname.startsWith(`${match}/`);

/** Tab-style links in the header (wider screens). */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
      {LINKS.map((l) => {
        const active = isActive(pathname, l.match);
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

/** Phones: the same three tabs fixed at the bottom, in thumb reach. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden">
      <ul className="mx-auto grid max-w-2xl grid-cols-3">
        {LINKS.map(({ href, match, label, icon: Icon }) => {
          const active = isActive(pathname, match);
          return (
            <li key={href}>
              <Link
                href={href}
                {...(active ? { "aria-current": "page" as const } : {})}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs transition-colors duration-150 active:bg-press active:duration-0 ${
                  active ? "font-semibold text-accent" : "font-medium text-muted"
                }`}
              >
                <Icon aria-hidden size={20} strokeWidth={1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
