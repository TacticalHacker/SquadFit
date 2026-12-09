import {
  SQUAD_ID,
  lockedProgramChanges,
  programStatus,
  validateProgram,
  type AdminProgram,
  type AdminProgramAction,
  type Program,
  type ProgramInput,
  type ProgramIssue,
} from "@calci/shared";
import type { APIGatewayProxyResultV2 } from "aws-lambda";
import type { Deps } from "./deps";
import { apiError } from "./http";
import { programInfo, squadToday } from "./program";
import { newProgramId } from "./program-repo";

/**
 * Feature 027 admin rules (research R11). Every write is conditional on the `updatedAt` the admin read (409 STALE);
 * rule breaks are 409 PROGRAM_RULE with `fields`, like raids. Never log program text.
 */

const ruleError = (issues: readonly ProgramIssue[]) =>
  apiError(409, "PROGRAM_RULE", issues[0]!.message, Object.fromEntries(issues.map((i) => [i.field, i.message])));
const stale = () => apiError(409, "STALE", "Someone else changed this program; reload");

export async function adminView(p: Program, today: string, deps: Pick<Deps, "programs">): Promise<AdminProgram> {
  return {
    ...programInfo(p, today),
    publishedAt: p.publishedAt ?? null,
    cancelledAt: p.cancelledAt ?? null,
    updatedAt: p.updatedAt,
    joined: (await deps.programs.listJoined(p.programId)).length,
  };
}

export async function listAdminPrograms(deps: Deps): Promise<AdminProgram[]> {
  const today = await squadToday(deps);
  const programs = (await deps.programs.listPrograms(SQUAD_ID)).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return Promise.all(programs.map((p) => adminView(p, today, deps)));
}

const fromInput = (input: ProgramInput) => ({
  name: input.name,
  pitch: input.pitch,
  startDate: input.startDate,
  lengthDays: input.lengthDays,
  checks: input.checks as Program["checks"],
  clearDays: input.clearDays,
  sections: input.sections,
  weekFocus: input.weekFocus.filter((w) => w.length > 0),
  suggestedTargets: input.suggestedTargets ?? null,
});

type Outcome = { ok: true; program: Program | null } | { ok: false; response: APIGatewayProxyResultV2 };

export async function createProgram(input: ProgramInput, adminId: string, deps: Deps): Promise<Outcome> {
  const now = deps.now();
  const nowIso = now.toISOString();
  const program: Program = { programId: newProgramId(now), squadId: SQUAD_ID, ...fromInput(input), createdBy: adminId, createdAt: nowIso, updatedBy: adminId, updatedAt: nowIso };
  const issues = validateProgram(program, [], await squadToday(deps), false);
  if (issues.length) return { ok: false, response: ruleError(issues) };
  if ((await deps.programs.putProgram(program, null)) === "stale") return { ok: false, response: stale() };
  return { ok: true, program };
}

export async function updateProgram(programId: string, body: AdminProgramAction, adminId: string, deps: Deps): Promise<Outcome> {
  const prev = await deps.programs.getProgram(programId);
  if (!prev) return { ok: false, response: apiError(404, "NOT_FOUND", "Program not found") };
  if (prev.updatedAt !== body.expectedUpdatedAt) return { ok: false, response: stale() };
  const today = await squadToday(deps);
  const status = programStatus(prev, today);
  const nowIso = deps.now().toISOString();
  const stamp = { updatedBy: adminId, updatedAt: nowIso };
  const others = (await deps.programs.listPrograms(SQUAD_ID)).filter((p) => p.programId !== programId);

  let next: Program;
  switch (body.action) {
    case "edit": {
      next = { ...prev, ...fromInput(body.input), ...stamp };
      const locked = lockedProgramChanges(prev, next, status);
      if (locked.length) return { ok: false, response: ruleError(locked) };
      // A started program keeps its (locked) past start date, so date rules are checked from that start.
      const asOf = status === "live" || status === "settling" ? prev.startDate : today;
      const issues = validateProgram(next, others, asOf, !!prev.publishedAt);
      if (issues.length) return { ok: false, response: ruleError(issues) };
      break;
    }
    case "publish": {
      if (status !== "draft") return { ok: false, response: ruleError([{ field: "status", message: "Only drafts can be published" }]) };
      next = { ...prev, publishedAt: nowIso, ...stamp };
      const issues = validateProgram(next, others, today, true);
      if (issues.length) return { ok: false, response: ruleError(issues) };
      break;
    }
    case "cancel": {
      if (status === "draft" || status === "ended" || status === "cancelled") return { ok: false, response: ruleError([{ field: "status", message: "Only published programs that haven't ended can be cancelled" }]) };
      next = { ...prev, cancelledAt: nowIso, ...stamp };
      break;
    }
    case "delete": {
      if (status !== "draft" && status !== "upcoming") return { ok: false, response: ruleError([{ field: "status", message: "Only drafts and upcoming programs can be deleted" }]) };
      if ((await deps.programs.deleteProgram(programId, prev.updatedAt)) === "stale") return { ok: false, response: stale() };
      // Nobody has counted days yet: memberships and their "joined" moments go too.
      for (const m of await deps.programs.listJoined(programId)) {
        await deps.programs.deleteMembership(m.userId, programId);
        await deps.squad.deleteFeed(m.userId, `prog#${programId}#joined`);
      }
      return { ok: true, program: null };
    }
  }
  if ((await deps.programs.putProgram(next, prev.updatedAt)) === "stale") return { ok: false, response: stale() };
  if (next.startDate !== prev.startDate) await moveJoinDates(next, deps);
  return { ok: true, program: next };
}

/**
 * The start of a program that hasn't begun moved (the date is locked once it's live): everyone who already joined
 * joined before the start, so their join date is the new start. Without this an earlier start leaves them with a
 * window that begins in the future (days that should count don't, and the card's reads run backwards).
 * Version-conditional with one retry, like every membership write.
 */
async function moveJoinDates(program: Program, deps: Deps) {
  for (const listed of await deps.programs.listJoined(program.programId)) {
    let m: typeof listed | null = listed;
    for (let attempt = 0; attempt < 2 && m && !m.leftAt && m.joinDate !== program.startDate; attempt++) {
      const moved = { ...m, joinDate: program.startDate, version: m.version + 1, updatedAt: deps.now().toISOString() };
      if ((await deps.programs.putMembership(moved, m.version)) === "ok") break;
      m = await deps.programs.getMembership(m.userId, program.programId);
    }
  }
}
