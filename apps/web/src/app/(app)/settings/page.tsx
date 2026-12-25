import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Shield, TestTube } from "lucide-react";
import { ProfileForm } from "@/components/profile-form";
import { SquadSettingsForm } from "@/components/squad-settings-form";
import { FastingSettingsForm } from "@/components/fasting-settings-form";
import { cardClass, noticeWarnClass, secondaryButtonClass } from "@/components/form-bits";
import { removeAvatar } from "@/server/actions/profile";
import { signOut } from "@/server/actions/auth";
import { getMe, requireProfile } from "@/server/session";
import { AiKeyStatusSchema, HealthSyncStatusSchema } from "@calci/shared";
import { ConnectAiSection } from "@/components/connect-ai-section";
import { HealthSyncSection } from "@/components/health-sync-section";
import { MusePrompt } from "@/lib/muse-prompt";
import { apiFetch } from "@/server/api";
import { PasswordForm } from "./password-form";
import { BrandLoader } from "@/components/brand";
import { LAB_COPY } from "@/lib/plain";

export const metadata = { title: "Settings · SquadFit" };

async function ProfileSection() {
  const { username, profile } = await requireProfile();
  return (
    <section aria-labelledby="profile-heading" className="flex flex-col gap-4">
      <h2 id="profile-heading" className="text-xl font-semibold">
        Profile
      </h2>
      <p className="text-sm text-muted">
        Username: <span className="font-medium text-ink">{username}</span> (can&apos;t be changed)
      </p>
      {profile.targetsConfirmed ? null : (
        <p className={noticeWarnClass}>Your daily goals aren&apos;t confirmed yet. Check them and save to share them with the squad.</p>
      )}
      <ProfileForm
        mode="edit"
        submitLabel="Save"
        initial={{
          displayName: profile.displayName,
          timezone: profile.timezone,
          dailyCalorieTarget: profile.dailyCalorieTarget,
          dailyProteinTarget: profile.dailyProteinTarget,
          bodyWeightKg: profile.bodyWeightKg,
          avatarUrl: profile.avatarUrl,
        }}
      />
      {profile.avatarUrl ? (
        <form action={removeAvatar}>
          <button type="submit" className={secondaryButtonClass}>
            Remove photo
          </button>
        </form>
      ) : null}
    </section>
  );
}

async function SquadSection() {
  const { profile } = await requireProfile();
  return (
    <section id="squad" aria-labelledby="squad-heading" className="flex flex-col gap-4">
      <h2 id="squad-heading" className="text-xl font-semibold">
        Squad
      </h2>
      <SquadSettingsForm initial={profile.squad} />
    </section>
  );
}

async function FastingSection() {
  const { profile } = await requireProfile();
  return (
    <section id="fasting" aria-labelledby="fasting-heading" className="flex flex-col gap-4">
      <h2 id="fasting-heading" className="text-xl font-semibold">
        Fasting
      </h2>
      <FastingSettingsForm initial={profile.fasting} />
    </section>
  );
}

const SOURCE_LABEL = { mcp: "AI agent", shortcut: "Shortcut", health_auto_export: "Health Auto Export", manual: "Manual" } as const;

/** Only an https link is used for the Shortcut button (feature 012); anything else hides it. */
function shortcutUrl(): string | null {
  const raw = process.env.HEALTH_SHORTCUT_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

/** Feature 043: the member's own AI key, the MCP URL and the prompt to paste into Muse. */
async function ConnectAiSettings() {
  const { username, profile } = await requireProfile();
  const { key } = await apiFetch("/me/ai-key", { schema: AiKeyStatusSchema });
  const mcpUrl = new URL("/mcp", process.env.API_URL).href;
  return (
    <section id="ai" aria-labelledby="ai-heading" className="flex flex-col gap-4">
      <h2 id="ai-heading" className="text-xl font-semibold">
        Connect your AI
      </h2>
      <ConnectAiSection
        keyCreated={
          key ? new Intl.DateTimeFormat("en-GB", { timeZone: profile.timezone, day: "numeric", month: "short", year: "numeric" }).format(new Date(key.createdAt)) : null
        }
        mcpUrl={mcpUrl}
        musePrompt={new MusePrompt(username, mcpUrl).text()}
      />
    </section>
  );
}

async function HealthSection() {
  const { profile } = await requireProfile();
  const status = await apiFetch("/me/health-sync", { schema: HealthSyncStatusSchema });
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: profile.timezone, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <section id="health" aria-labelledby="health-heading" className="flex flex-col gap-4">
      <h2 id="health-heading" className="text-xl font-semibold">
        Apple Health sync
      </h2>
      <HealthSyncSection
        view={{
          token: status.token ? { created: fmt(status.token.createdAt), lastUsed: status.token.lastUsedAt ? fmt(status.token.lastUsedAt) : null } : null,
          lastSync: status.lastSync ? { when: fmt(status.lastSync.syncedAt), source: SOURCE_LABEL[status.lastSync.source] } : null,
          steps: status.steps,
        }}
        endpointUrl={`${process.env.API_URL ?? ""}/integrations/activity`}
        shortcutUrl={shortcutUrl()}
      />
    </section>
  );
}

/** Feature 015: only admins see the link (the page and the API check again). */
async function AdminLink() {
  const me = await getMe();
  if (!me.isAdmin) return null;
  return (
    <Link href="/settings/admin" className={`flex min-h-12 items-center gap-3 px-4 py-3 font-medium text-ink hover:bg-surface-2 active:bg-line ${cardClass}`}>
      <Shield aria-hidden size={18} strokeWidth={1.75} className="text-accent" />
      <span className="flex-1">Admin: members and exercise library</span>
      <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="text-faint" />
    </Link>
  );
}

/** Feature 044: the member's own blood test results. */
function LabResultsLink() {
  return (
    <Link href="/settings/lab-results" className={`flex min-h-12 items-center gap-3 px-4 py-3 text-ink hover:bg-surface-2 active:bg-line ${cardClass}`}>
      <TestTube aria-hidden size={18} strokeWidth={1.75} className="text-accent" />
      <span className="flex-1">
        <span className="block font-medium">{LAB_COPY.title}</span>
        <span className="block text-sm text-muted">{LAB_COPY.private}</span>
      </span>
      <ChevronRight aria-hidden size={18} strokeWidth={1.75} className="text-faint" />
    </Link>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-10">
      <h1 className="text-3xl font-semibold tracking-[-0.02em]">Settings</h1>
      <Suspense fallback={null}>
        <AdminLink />
      </Suspense>
      <LabResultsLink />
      <Suspense fallback={<BrandLoader compact />}>
        <ProfileSection />
      </Suspense>
      <Suspense fallback={null}>
        <SquadSection />
      </Suspense>
      <Suspense fallback={null}>
        <FastingSection />
      </Suspense>
      <Suspense fallback={null}>
        <ConnectAiSettings />
      </Suspense>
      <Suspense fallback={null}>
        <HealthSection />
      </Suspense>
      <section aria-labelledby="password-heading" className="flex flex-col gap-4">
        <h2 id="password-heading" className="text-xl font-semibold">
          Password
        </h2>
        <PasswordForm />
      </section>
      <form action={signOut} className="border-t border-line pt-6">
        <button type="submit" className={secondaryButtonClass}>
          Sign out
        </button>
      </form>
    </div>
  );
}
