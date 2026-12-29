import { Anchor, ArrowUpRight, CalendarCheck, Dumbbell, Flag, Rocket, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import type { SquadRoleId, WrappedRole, WrappedRunner } from "@calci/shared";
import { ROLES_COPY, ROLE_TITLE, roleFactLine } from "@/lib/plain";
import { RunnerAvatar } from "./runner-avatar";

const ICON: Record<SquadRoleId, LucideIcon> = {
  anchor: Anchor,
  climber: TrendingUp,
  improver: ArrowUpRight,
  "pr-hunter": Trophy,
  workhorse: Dumbbell,
  "front-runner": Flag,
  comeback: Rocket,
  regular: CalendarCheck,
};

/**
 * Feature 046: one role per runner, in finishing order, so nobody is just "last". Figures are counts, streak days or
 * a percent on a built-in lift: never kg or volume (constitution VI).
 */
export function RolesCard({ roles, runners }: { roles: readonly WrappedRole[]; runners: readonly WrappedRunner[] }) {
  const byId = new Map(runners.map((r) => [r.userId, r]));
  const compact = roles.length > 6;
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-5 pb-4">
      <div>
        <h2 className="eyebrow">{ROLES_COPY.eyebrow}</h2>
        <p className="font-display text-[2.5rem] leading-none font-extrabold uppercase">{ROLES_COPY.title}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {roles.map((role) => {
          const runner = byId.get(role.userId);
          if (!runner) return null;
          const Icon = ICON[role.role];
          return (
            <li
              key={role.userId}
              className={`flex items-center gap-3 rounded-card border px-3 ${compact ? "py-1.5" : "py-2.5"} ${runner.isYou ? "border-accent bg-accent-soft" : "border-transparent bg-surface"}`}
            >
              <RunnerAvatar name={runner.displayName} avatarUrl={runner.avatarUrl} isYou={runner.isYou} size={compact ? 32 : 40} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${runner.isYou ? "font-semibold text-accent" : "text-ink-2"}`}>
                  {runner.isYou ? ROLES_COPY.you : runner.displayName}
                </span>
                <span className="block font-display text-xl leading-tight font-extrabold uppercase">{ROLE_TITLE[role.role]}</span>
                <span className="block truncate text-xs text-muted">{roleFactLine(role.role, role.value, role.lift)}</span>
              </span>
              <Icon aria-hidden size={20} strokeWidth={1.75} className={runner.isYou ? "text-accent" : "text-muted"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
