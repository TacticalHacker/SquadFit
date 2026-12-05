import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { TitleId, WeekFacts } from "@calci/shared";

/**
 * Feature 026 storage (specs/026-weekly-squad-league/data-model.md):
 * - member week `USER#<sub> / LEAGUE#<ws>`, listed by `gsi1pk = LEAGUE#<squad>#<ws>`, `gsi1sk = <sub>`
 * - frozen week `LEAGUE#<squad> / WEEK#<ws>`; title awards `LEAGUE#<squad> / TITLES#<YYYY-MM>`
 * Never log item contents (constitution VI).
 */
export interface LeagueWeekItem {
  userId: string;
  weekStart: string;
  facts: WeekFacts;
  points: number;
  reachedAt: string;
  /** Values before the first change on squad date `date` (movement baseline, research R4). */
  dayStart: { date: string; points: number; reachedAt: string };
  /** Set once by the first write after the week closed: the value at close (research R3). */
  closed?: { points: number; reachedAt: string };
  updatedAt: string;
}
export interface FrozenWeek {
  weekStart: string;
  rows: { userId: string; rank: number; points: number }[];
  championId: string | null;
  frozenAt: string;
}
export interface TitleAwards {
  month: string;
  awards: { title: TitleId; userId: string; value: number }[];
  awardedAt: string;
}

export interface LeagueRepo {
  getWeek(userId: string, weekStart: string): Promise<LeagueWeekItem | null>;
  putWeek(item: LeagueWeekItem, squadId: string): Promise<void>;
  /** Every member's item for one week (gsi1). */
  listWeek(squadId: string, weekStart: string): Promise<LeagueWeekItem[]>;
  getFrozen(squadId: string, weekStart: string): Promise<FrozenWeek | null>;
  /** false when the week was already frozen. */
  putFrozenIfAbsent(squadId: string, week: FrozenWeek): Promise<boolean>;
  /** Newest first. */
  listFrozen(squadId: string, limit: number): Promise<FrozenWeek[]>;
  getTitles(squadId: string, month: string): Promise<TitleAwards | null>;
  putTitlesIfAbsent(squadId: string, awards: TitleAwards): Promise<boolean>;
}

const userPk = (id: string) => `USER#${id}`;
const weekSk = (ws: string) => `LEAGUE#${ws}`;
const squadPk = (squadId: string) => `LEAGUE#${squadId}`;
const gsiPk = (squadId: string, ws: string) => `LEAGUE#${squadId}#${ws}`;
const isConditionFailure = (err: unknown) => err instanceof Error && err.name === "ConditionalCheckFailedException";

function toWeek(i: Record<string, unknown>): LeagueWeekItem {
  return {
    userId: i.userId as string,
    weekStart: i.weekStart as string,
    facts: i.facts as WeekFacts,
    points: i.points as number,
    reachedAt: i.reachedAt as string,
    dayStart: i.dayStart as LeagueWeekItem["dayStart"],
    ...(i.closed ? { closed: i.closed as NonNullable<LeagueWeekItem["closed"]> } : {}),
    updatedAt: i.updatedAt as string,
  };
}
const toFrozen = (i: Record<string, unknown>): FrozenWeek => ({
  weekStart: i.weekStart as string,
  rows: (i.rows as FrozenWeek["rows"]) ?? [],
  championId: (i.championId as string | null | undefined) ?? null,
  frozenAt: i.frozenAt as string,
});

export class DynamoLeagueRepo implements LeagueRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async getWeek(userId: string, weekStart: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: userPk(userId), sk: weekSk(weekStart) } }));
    return res.Item ? toWeek(res.Item) : null;
  }

  async putWeek(item: LeagueWeekItem, squadId: string) {
    await this.doc.send(
      new PutCommand({
        TableName: this.tableName,
        Item: { pk: userPk(item.userId), sk: weekSk(item.weekStart), gsi1pk: gsiPk(squadId, item.weekStart), gsi1sk: item.userId, ...item },
      }),
    );
  }

  async listWeek(squadId: string, weekStart: string) {
    const items: LeagueWeekItem[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: "gsi1",
          KeyConditionExpression: "gsi1pk = :p",
          ExpressionAttributeValues: { ":p": gsiPk(squadId, weekStart) },
          ExclusiveStartKey: startKey,
        }),
      );
      items.push(...(res.Items ?? []).map(toWeek));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  async getFrozen(squadId: string, weekStart: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: squadPk(squadId), sk: `WEEK#${weekStart}` } }));
    return res.Item ? toFrozen(res.Item) : null;
  }

  async putFrozenIfAbsent(squadId: string, week: FrozenWeek) {
    try {
      await this.doc.send(
        new PutCommand({ TableName: this.tableName, Item: { pk: squadPk(squadId), sk: `WEEK#${week.weekStart}`, ...week }, ConditionExpression: "attribute_not_exists(sk)" }),
      );
      return true;
    } catch (err) {
      if (isConditionFailure(err)) return false;
      throw err;
    }
  }

  async listFrozen(squadId: string, limit: number) {
    const res = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :p)",
        ExpressionAttributeValues: { ":pk": squadPk(squadId), ":p": "WEEK#" },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (res.Items ?? []).map(toFrozen);
  }

  async getTitles(squadId: string, month: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: squadPk(squadId), sk: `TITLES#${month}` } }));
    return res.Item ? { month: res.Item.month as string, awards: res.Item.awards as TitleAwards["awards"], awardedAt: res.Item.awardedAt as string } : null;
  }

  async putTitlesIfAbsent(squadId: string, awards: TitleAwards) {
    try {
      await this.doc.send(
        new PutCommand({ TableName: this.tableName, Item: { pk: squadPk(squadId), sk: `TITLES#${awards.month}`, ...awards }, ConditionExpression: "attribute_not_exists(sk)" }),
      );
      return true;
    } catch (err) {
      if (isConditionFailure(err)) return false;
      throw err;
    }
  }
}
