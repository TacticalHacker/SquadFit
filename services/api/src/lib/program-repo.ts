import { randomBytes } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Milestones, Program, ProgramGoal } from "@calci/shared";

/**
 * Feature 027 storage (specs/027-squad-programs/data-model.md):
 * - program `PROGRAM#<id> / META`, listed by `gsi1pk = SQUADPROGRAMS#<squad>`, `gsi1sk = <startDate>#<id>`
 * - membership `USER#<sub> / PROGRAM#<id>`, listed by `gsi1pk = PROGRAMMEMBERS#<id>`, `gsi1sk = <joinedAt>#<sub>` only
 *   while joined (removed on leave)
 * Never log item contents (constitution VI).
 */
export interface Membership {
  userId: string;
  programId: string;
  joinedAt: string;
  /** Member-local; kept on rejoin. */
  joinDate: string;
  goal: ProgramGoal;
  leftAt?: string;
  counted: string[];
  milestones: Milestones;
  clearedAt?: string;
  version: number;
  updatedAt: string;
}

export interface ProgramRepo {
  listPrograms(squadId: string): Promise<Program[]>;
  getProgram(programId: string): Promise<Program | null>;
  /** Conditional: create when `expectedUpdatedAt` is null, else only if the stored `updatedAt` matches. */
  putProgram(program: Program, expectedUpdatedAt: string | null): Promise<"ok" | "stale">;
  deleteProgram(programId: string, expectedUpdatedAt: string): Promise<"ok" | "stale">;
  getMembership(userId: string, programId: string): Promise<Membership | null>;
  /** All of a member's memberships (joined or left). */
  listMemberships(userId: string): Promise<Membership[]>;
  /** Members currently joined, in join order (gsi1). */
  listJoined(programId: string): Promise<Membership[]>;
  /** Conditional on the stored `version` (`expectedVersion` 0 = must not exist). */
  putMembership(m: Membership, expectedVersion: number): Promise<"ok" | "stale">;
  deleteMembership(userId: string, programId: string): Promise<void>;
}

/** `pg-<yyyyMMdd>-<6 base36>`. */
export function newProgramId(now: Date): string {
  const n = randomBytes(4).readUInt32BE(0).toString(36).padStart(6, "0").slice(-6);
  return `pg-${now.toISOString().slice(0, 10).replaceAll("-", "")}-${n}`;
}

const programPk = (id: string) => `PROGRAM#${id}`;
const META = "META";
const listPk = (squadId: string) => `SQUADPROGRAMS#${squadId}`;
const userPk = (id: string) => `USER#${id}`;
const memberSk = (programId: string) => `PROGRAM#${programId}`;
const membersPk = (programId: string) => `PROGRAMMEMBERS#${programId}`;
const isConditionFailure = (err: unknown) => err instanceof Error && err.name === "ConditionalCheckFailedException";

function toProgram(i: Record<string, unknown>): Program {
  return {
    programId: i.programId as string,
    squadId: i.squadId as string,
    name: i.name as string,
    pitch: (i.pitch as string | undefined) ?? "",
    startDate: i.startDate as string,
    lengthDays: i.lengthDays as number,
    checks: i.checks as Program["checks"],
    clearDays: i.clearDays as number,
    sections: (i.sections as Program["sections"] | undefined) ?? [],
    weekFocus: (i.weekFocus as string[] | undefined) ?? [],
    suggestedTargets: (i.suggestedTargets as Program["suggestedTargets"] | undefined) ?? null,
    ...(typeof i.publishedAt === "string" ? { publishedAt: i.publishedAt } : {}),
    ...(typeof i.cancelledAt === "string" ? { cancelledAt: i.cancelledAt } : {}),
    createdBy: i.createdBy as string,
    createdAt: i.createdAt as string,
    updatedBy: i.updatedBy as string,
    updatedAt: i.updatedAt as string,
  };
}

function toMembership(i: Record<string, unknown>): Membership {
  return {
    userId: i.userId as string,
    programId: i.programId as string,
    joinedAt: i.joinedAt as string,
    joinDate: i.joinDate as string,
    goal: i.goal as ProgramGoal,
    ...(typeof i.leftAt === "string" ? { leftAt: i.leftAt } : {}),
    counted: (i.counted as string[] | undefined) ?? [],
    milestones: (i.milestones as Milestones | undefined) ?? {},
    ...(typeof i.clearedAt === "string" ? { clearedAt: i.clearedAt } : {}),
    version: (i.version as number | undefined) ?? 0,
    updatedAt: i.updatedAt as string,
  };
}

export class DynamoProgramRepo implements ProgramRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  private async queryAll(input: Omit<ConstructorParameters<typeof QueryCommand>[0], "TableName" | "ExclusiveStartKey">) {
    const items: Record<string, unknown>[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(new QueryCommand({ TableName: this.tableName, ...input, ExclusiveStartKey: startKey }));
      items.push(...(res.Items ?? []));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  async listPrograms(squadId: string) {
    const items = await this.queryAll({ IndexName: "gsi1", KeyConditionExpression: "gsi1pk = :pk", ExpressionAttributeValues: { ":pk": listPk(squadId) } });
    return items.map(toProgram);
  }

  async getProgram(programId: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: programPk(programId), sk: META } }));
    return res.Item ? toProgram(res.Item) : null;
  }

  async putProgram(program: Program, expectedUpdatedAt: string | null) {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { pk: programPk(program.programId), sk: META, gsi1pk: listPk(program.squadId), gsi1sk: `${program.startDate}#${program.programId}`, ...program },
          ...(expectedUpdatedAt === null
            ? { ConditionExpression: "attribute_not_exists(pk)" }
            : { ConditionExpression: "updatedAt = :expected", ExpressionAttributeValues: { ":expected": expectedUpdatedAt } }),
        }),
      );
      return "ok" as const;
    } catch (err) {
      if (isConditionFailure(err)) return "stale" as const;
      throw err;
    }
  }

  async deleteProgram(programId: string, expectedUpdatedAt: string) {
    try {
      await this.doc.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { pk: programPk(programId), sk: META },
          ConditionExpression: "updatedAt = :expected",
          ExpressionAttributeValues: { ":expected": expectedUpdatedAt },
        }),
      );
      return "ok" as const;
    } catch (err) {
      if (isConditionFailure(err)) return "stale" as const;
      throw err;
    }
  }

  async getMembership(userId: string, programId: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: userPk(userId), sk: memberSk(programId) }, ConsistentRead: true }));
    return res.Item ? toMembership(res.Item) : null;
  }

  async listMemberships(userId: string) {
    const items = await this.queryAll({
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :sk)",
      ExpressionAttributeValues: { ":pk": userPk(userId), ":sk": "PROGRAM#" },
    });
    return items.map(toMembership);
  }

  async listJoined(programId: string) {
    const items = await this.queryAll({ IndexName: "gsi1", KeyConditionExpression: "gsi1pk = :pk", ExpressionAttributeValues: { ":pk": membersPk(programId) } });
    return items.map(toMembership);
  }

  async putMembership(m: Membership, expectedVersion: number) {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: {
            pk: userPk(m.userId),
            sk: memberSk(m.programId),
            ...(m.leftAt ? {} : { gsi1pk: membersPk(m.programId), gsi1sk: `${m.joinedAt}#${m.userId}` }),
            ...m,
          },
          ...(expectedVersion === 0
            ? { ConditionExpression: "attribute_not_exists(pk)" }
            : { ConditionExpression: "version = :v", ExpressionAttributeValues: { ":v": expectedVersion } }),
        }),
      );
      return "ok" as const;
    } catch (err) {
      if (isConditionFailure(err)) return "stale" as const;
      throw err;
    }
  }

  async deleteMembership(userId: string, programId: string) {
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { pk: userPk(userId), sk: memberSk(programId) } }));
  }
}
