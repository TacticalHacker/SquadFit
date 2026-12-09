/**
 * Operator tool for user accounts (spec FR-004, FR-004b).
 *
 *   pnpm admin create-user <username> [--stage dev|prod]
 *   pnpm admin reset-password <username> [--stage dev|prod]
 *   pnpm admin list-users [--stage dev|prod]
 *   pnpm admin ai-key issue|revoke <username> [--stage dev|prod]   (feature 004: AI client access keys)
 *   pnpm admin ai-key list [--stage dev|prod]
 *   pnpm admin waitlist list [--stage dev|prod]                    (feature 009: invite requests, newest first)
 *   pnpm admin squad backfill [--stage dev|prod]                   (feature 010: build squad stats from history, no feed items)
 *   pnpm admin squad timezone <IANA> [--stage dev|prod]            (feature 013: month boundaries for the boards)
 *   pnpm admin squad migrate-reactions [--stage dev|prod]          (feature 013: high-fives become 💪, safe to re-run)
 *   pnpm admin squad migrate-sessions [--stage dev|prod]           (feature 026: PR cards fold into session cards, safe to re-run)
 *   pnpm admin squad league-backfill [--stage dev|prod]            (feature 026: this week's league points for every member)
 *   pnpm admin gym merge <gx-id> <gc-id>... [--dry-run] [--stage dev|prod]  (members' own exercises → a library exercise, history kept)
 *   pnpm admin gym equipment-migrate [--apply] [--stage dev|prod]  (feature 029: merge duplicates, assign obvious equipment; preview without --apply)
 *   pnpm admin gym volume-backfill [--stage dev|prod]              (features 023/025: stored volume, minutes and calories from ticked sets only, safe to re-run)
 *   pnpm admin admins add|remove <username> [--stage dev|prod]     (feature 015: the Cognito group "admin" manages the exercise library)
 *   pnpm admin admins list [--stage dev|prod]
 *
 * Needs AWS credentials for the target account (AWS_PROFILE etc).
 */
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminRemoveUserFromGroupCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  ListUsersInGroupCommand,
  type UserType,
} from "@aws-sdk/client-cognito-identity-provider";
import { SQUAD_ID, UsernameSchema, isValidTimeZone } from "@calci/shared";
import { generateToken, hashToken } from "@calci/shared/ai-credential";
import { DynamoCredentialRepo } from "../../services/api/src/lib/credential-repo";
import { DynamoProfileRepo } from "../../services/api/src/lib/profile-repo";
import { DynamoSquadRepo } from "../../services/api/src/lib/squad-repo";
import { DynamoRaidRepo } from "../../services/api/src/lib/raid-repo";
import { refreshSquadStats } from "../../services/api/src/lib/squad-stats";
import { DynamoActivityRepo } from "../../services/api/src/lib/activity-repo";
import { DynamoFoodRepo } from "../../services/api/src/lib/food-repo";
import { DynamoLeagueRepo } from "../../services/api/src/lib/league-repo";
import { refreshLeague } from "../../services/api/src/lib/league";
import { migrateMemberSessions } from "../../services/api/src/lib/session-migrate";
import { DynamoWaitlistRepo } from "../../services/api/src/lib/waitlist-repo";
import { DynamoWorkoutRepo } from "../../services/api/src/lib/workout-repo";
import { AWS_REGION } from "../lib/config";
import { formatSnippets, parseAiKeySubcommand } from "./ai-key";
import { equipmentMigrate, mergeOwnExercises } from "./gym-merge";
import { backfillGymVolume } from "./gym-volume";
import { generateTempPassword } from "./temp-password";

const USAGE = `Usage:
  pnpm admin create-user <username> [--stage dev|prod]
  pnpm admin reset-password <username> [--stage dev|prod]
  pnpm admin list-users [--stage dev|prod]
  pnpm admin ai-key issue|revoke <username> [--stage dev|prod]
  pnpm admin ai-key list [--stage dev|prod]
  pnpm admin waitlist list [--stage dev|prod]
  pnpm admin squad backfill [--stage dev|prod]
  pnpm admin squad timezone <IANA> [--stage dev|prod]
  pnpm admin squad migrate-reactions [--stage dev|prod]
  pnpm admin squad migrate-sessions [--stage dev|prod]
  pnpm admin squad league-backfill [--stage dev|prod]
  pnpm admin gym merge <gx-id> <gc-id>... [--dry-run] [--stage dev|prod]
  pnpm admin gym equipment-migrate [--apply] [--stage dev|prod]
  pnpm admin gym volume-backfill [--stage dev|prod]
  pnpm admin admins add|remove <username> [--stage dev|prod]
  pnpm admin admins list [--stage dev|prod]`;

const ADMIN_GROUP = "admin";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parseArgs(argv: string[]) {
  const args = argv.filter((a) => a !== "--");
  const stageIdx = args.indexOf("--stage");
  let stage = "dev";
  if (stageIdx !== -1) {
    stage = args[stageIdx + 1] ?? fail(USAGE);
    args.splice(stageIdx, 2);
  }
  if (stage !== "dev" && stage !== "prod") fail(`Unknown stage "${stage}". Use dev or prod.`);
  const [command, username, third, ...rest] = args;
  return { command, username, third, stage, rest };
}

const ddb = new DynamoDBClient({ region: AWS_REGION });

async function stackOutput(stack: "Auth" | "Data" | "Api", key: string, stage: string, region: string): Promise<string> {
  const cfn = new CloudFormationClient({ region });
  try {
    const { Stacks } = await cfn.send(new DescribeStacksCommand({ StackName: `Calci-${stage}-${stack}` }));
    const value = Stacks?.[0]?.Outputs?.find((o) => o.OutputKey === key)?.OutputValue;
    if (value) return value;
  } catch (err) {
    // Say what AWS said: an expired login or wrong profile is far more likely than a missing stack.
    const name = err instanceof Error ? err.name : "UnknownError";
    const message = err instanceof Error ? err.message : String(err);
    if (name !== "ValidationError") {
      return fail(`AWS refused the request (${name}: ${message}). Profile: ${process.env.AWS_PROFILE ?? "default"}. Try \`aws login --profile ${process.env.AWS_PROFILE ?? "macmini-raj"}\` or check the profile.`);
    }
  }
  return fail(`Could not find the ${key} output of stack Calci-${stage}-${stack} in ${region}. Is it deployed (pnpm deploy:${stage})?`);
}

const findUserPoolId = (stage: string, region: string) => stackOutput("Auth", "UserPoolId", stage, region);

/** Cognito username → the `sub` that every table item is keyed by. */
async function findUserSub(idp: CognitoIdentityProviderClient, userPoolId: string, username: string): Promise<string> {
  try {
    const res = await idp.send(new AdminGetUserCommand({ UserPoolId: userPoolId, Username: username }));
    const sub = res.UserAttributes?.find((a) => a.Name === "sub")?.Value;
    if (sub) return sub;
  } catch (err) {
    if (!(err instanceof Error && err.name === "UserNotFoundException")) throw err;
  }
  return fail("No such user");
}

/** AI client access keys (feature 004): the secret is printed once and only its hash is stored. */
async function aiKey(sub: string | undefined, username: string | undefined, stage: string, region: string, idp: CognitoIdentityProviderClient, userPoolId: string) {
  const action = parseAiKeySubcommand(sub);
  if (!action) return fail(USAGE);
  const repo = new DynamoCredentialRepo(await stackOutput("Data", "TableName", stage, region), ddb);

  if (action === "list") {
    const users = await listAllUsers(idp, userPoolId);
    const rows = [];
    for (const u of users) {
      const id = u.Attributes?.find((a) => a.Name === "sub")?.Value;
      const cred = id ? await repo.get(id) : null;
      rows.push({ username: u.Username, hasKey: Boolean(cred), issued: cred?.createdAt.slice(0, 10) ?? "" });
    }
    console.table(rows); // never prints secrets or hashes
    return;
  }

  const name = requireUsername(username);
  const userId = await findUserSub(idp, userPoolId, name);
  if (action === "revoke") {
    console.log((await repo.revoke(userId)) ? `Revoked the AI key for ${name}.` : `${name} has no AI key.`);
    return;
  }
  const token = generateToken();
  await repo.issue(userId, hashToken(token), new Date().toISOString());
  const mcpUrl = `${await stackOutput("Api", "ApiUrl", stage, region)}/mcp`;
  console.log(`AI key for ${name} (shown once; issuing again rotates it and the old key stops working):`);
  console.log(`\n${token}\n`);
  console.log(formatSnippets(mcpUrl, token));
}

async function listAllUsers(idp: CognitoIdentityProviderClient, userPoolId: string): Promise<UserType[]> {
  const users: UserType[] = [];
  let token: string | undefined;
  do {
    const res = await idp.send(new ListUsersCommand({ UserPoolId: userPoolId, PaginationToken: token }));
    users.push(...(res.Users ?? []));
    token = res.PaginationToken;
  } while (token);
  return users;
}

function requireUsername(username: string | undefined): string {
  const parsed = UsernameSchema.safeParse(username);
  if (!parsed.success) return fail(`${parsed.error.issues[0]?.message ?? "Invalid username"}\n${USAGE}`);
  return parsed.data;
}

function printCredentials(username: string, tempPassword: string) {
  // Printed once, never logged elsewhere. Send privately; the user must change it on first sign-in.
  console.log(`username:           ${username}`);
  console.log(`temporary password: ${tempPassword}`);
  console.log("They will be asked to choose a new password when they sign in.");
}

async function main() {
  const { command, username, third, stage, rest } = parseArgs(process.argv.slice(2));
  // Always ap-south-1 (lib/config.ts); every client below is given it explicitly, whatever the profile says.
  const region = AWS_REGION;
  if (!command) fail(USAGE);

  // Feature 009: no Cognito needed.
  if (command === "waitlist") {
    if (username !== "list") fail(USAGE);
    const rows = await new DynamoWaitlistRepo(await stackOutput("Data", "TableName", stage, region), ddb).list();
    if (rows.length === 0) return void console.log("No invite requests yet.");
    for (const r of rows) console.log(`${r.createdAt}  ${r.primaryGoal.padEnd(15)}  ${r.name} <${r.email}>`);
    return;
  }

  // Own exercises folded into a built-in; squad stats are rebuilt like the backfill (no new feed items).
  if (command === "gym") {
    if (username === "volume-backfill") {
      const r = await backfillGymVolume(ddb, await stackOutput("Data", "TableName", stage, region));
      // Counts only (constitution VI).
      return void console.log(`members: ${r.members}, gym entries checked: ${r.checked}, volumes fixed: ${r.updated}`);
    }
    if (username === "equipment-migrate") {
      const apply = [third, ...rest].includes("--apply");
      const r = await equipmentMigrate(ddb, await stackOutput("Data", "TableName", stage, region), apply);
      // Exercise names and counts only: never members, sets or weights (constitution VI).
      console.log(`${apply ? "" : "[preview, nothing written] "}members: ${r.members}`);
      console.log(`merges (days moved):${Object.keys(r.merges).length ? "" : " none"}`);
      for (const [line, days] of Object.entries(r.merges).sort()) console.log(`  ${line}: ${days}`);
      console.log(`own exercises kept as they are: ${r.kept.join(", ") || "none"}`);
      console.log(`admin exercises retired: ${r.catalogRetired.join(", ") || "none"}`);
      console.log(`days given equipment: ${r.daysClassified}, days left for the member's question: ${r.daysToAsk}`);
      console.log(`days not combined (over the set limit): ${r.tooLong}, changed while running: ${r.conflicts}`);
      return;
    }
    if (username !== "merge" || !third) fail(USAGE);
    const dryRun = rest.includes("--dry-run");
    const sources = rest.filter((a) => a !== "--dry-run");
    const table = await stackOutput("Data", "TableName", stage, region);
    const r = await mergeOwnExercises(ddb, table, third!, sources, dryRun);
    // Counts only: never names or sets (constitution VI).
    console.log(`${dryRun ? "[dry run] " : ""}members: ${r.members}, days moved: ${r.moved}, days left (already logged the target): ${r.skipped}, own exercises retired: ${r.removed}${r.missing.length ? `, not found: ${r.missing.join(" ")}` : ""}`);
    return;
  }

  // Feature 010: no Cognito needed. History is trusted, nothing is flagged, and no feed item is created.
  if (command === "squad") {
    const table = await stackOutput("Data", "TableName", stage, region);
    if (username === "timezone") {
      const tz = third;
      if (!tz || !isValidTimeZone(tz)) fail("Give a valid IANA timezone, e.g. Asia/Kolkata");
      await new DynamoSquadRepo(table, ddb).putSquadSettings(SQUAD_ID, { timezone: tz! }, new Date().toISOString());
      return void console.log("Squad timezone set");
    }
    if (username === "migrate-reactions") {
      const r = await new DynamoSquadRepo(table, ddb).migrateHighFives();
      // Counts only (constitution VI).
      return void console.log(`high-fives converted: ${r.highFives}, feed items updated: ${r.items}`);
    }
    if (username === "migrate-sessions") {
      const squad = new DynamoSquadRepo(table, ddb);
      let prCards = 0;
      let reactions = 0;
      for (const m of await new DynamoProfileRepo(table, ddb).listCommunity()) {
        const r = await migrateMemberSessions(m.userId, squad);
        prCards += r.prCards;
        reactions += r.reactions;
      }
      // Counts only (constitution VI).
      return void console.log(`PR cards folded into sessions: ${prCards}, reactions moved: ${reactions}`);
    }
    if (username === "league-backfill") {
      const deps = {
        profiles: new DynamoProfileRepo(table, ddb),
        workouts: new DynamoWorkoutRepo(table, ddb),
        squad: new DynamoSquadRepo(table, ddb),
        activity: new DynamoActivityRepo(table, ddb),
        food: new DynamoFoodRepo(table, ddb),
        league: new DynamoLeagueRepo(table, ddb),
        now: () => new Date(),
      };
      const members = await deps.profiles.listCommunity();
      let scored = 0;
      for (const m of members) if ((await refreshLeague(m.userId, deps)) !== null) scored++;
      // Counts only: never names, points or ranks (constitution VI).
      return void console.log(`members: ${members.length}, with points this week: ${scored}`);
    }
    if (username !== "backfill") fail(USAGE);
    const deps = { profiles: new DynamoProfileRepo(table, ddb), workouts: new DynamoWorkoutRepo(table, ddb), squad: new DynamoSquadRepo(table, ddb), raids: new DynamoRaidRepo(table, ddb), now: () => new Date() };
    const members = await deps.profiles.listCommunity();
    let feedBefore = 0;
    let feedAfter = 0;
    let written = 0;
    for (const m of members) {
      feedBefore += (await deps.squad.listMemberFeed(m.userId)).length;
      await refreshSquadStats(m.userId, deps, { seed: true });
      if (await deps.squad.getStats(m.userId)) written++;
      feedAfter += (await deps.squad.listMemberFeed(m.userId)).length;
    }
    // Counts only: never names or figures (constitution VI).
    console.log(`members: ${members.length}, stats written: ${written}, new feed items: ${feedAfter - feedBefore}`);
    return;
  }

  const userPoolId = await findUserPoolId(stage, region);
  const idp = new CognitoIdentityProviderClient({ region });

  switch (command) {
    case "create-user": {
      const name = requireUsername(username);
      const tempPassword = generateTempPassword();
      try {
        await idp.send(
          new AdminCreateUserCommand({
            UserPoolId: userPoolId,
            Username: name,
            TemporaryPassword: tempPassword,
            MessageAction: "SUPPRESS", // no email on file
          }),
        );
      } catch (err) {
        if (err instanceof Error && err.name === "UsernameExistsException") fail("Username is taken");
        throw err;
      }
      printCredentials(name, tempPassword);
      return;
    }
    case "reset-password": {
      const name = requireUsername(username);
      const tempPassword = generateTempPassword();
      try {
        await idp.send(
          new AdminSetUserPasswordCommand({
            UserPoolId: userPoolId,
            Username: name,
            Password: tempPassword,
            Permanent: false,
          }),
        );
      } catch (err) {
        if (err instanceof Error && err.name === "UserNotFoundException") fail("No such user");
        throw err;
      }
      printCredentials(name, tempPassword);
      return;
    }
    // Feature 015: admins manage the gym exercise library. Usernames only; members re-sign-in to pick up the group.
    case "admins": {
      if (username === "list") {
        const names: string[] = [];
        let next: string | undefined;
        do {
          const res = await idp.send(new ListUsersInGroupCommand({ UserPoolId: userPoolId, GroupName: ADMIN_GROUP, NextToken: next }));
          names.push(...(res.Users ?? []).map((u) => u.Username ?? ""));
          next = res.NextToken;
        } while (next);
        return void console.log(names.length ? names.sort().join("\n") : "No admins yet.");
      }
      if (username !== "add" && username !== "remove") fail(USAGE);
      const name = requireUsername(third);
      try {
        const input = { UserPoolId: userPoolId, Username: name, GroupName: ADMIN_GROUP };
        await idp.send(username === "add" ? new AdminAddUserToGroupCommand(input) : new AdminRemoveUserFromGroupCommand(input));
      } catch (err) {
        if (err instanceof Error && err.name === "UserNotFoundException") fail("No such user");
        throw err;
      }
      return void console.log(username === "add" ? `${name} is now an admin (sign in again to use it).` : `${name} is no longer an admin (takes effect within an hour).`);
    }
    case "ai-key":
      return aiKey(username, third, stage, region, idp, userPoolId);
    case "list-users": {
      const users = await listAllUsers(idp, userPoolId);
      console.table(
        users.map((u) => ({
          username: u.Username,
          status: u.UserStatus, // FORCE_CHANGE_PASSWORD until first sign-in
          created: u.UserCreateDate?.toISOString().slice(0, 10),
        })),
      );
      return;
    }
    default:
      fail(`Unknown command "${command}"\n${USAGE}`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
