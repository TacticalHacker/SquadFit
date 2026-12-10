import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { FastEvent } from "@calci/shared";

/**
 * Fasting tracker: the member's manual start/end overrides. Key `USER#<sub>` / `FASTEV#<setAt>`, removed by the table
 * `ttl` after 30 days (the tracker only reads the last 9). Fasts themselves are derived on read from meal log times.
 */
export interface FastingRepo {
  putEvent(userId: string, event: FastEvent): Promise<void>;
  /** Events set at or after `sinceIso`, oldest first. */
  listEvents(userId: string, sinceIso: string): Promise<FastEvent[]>;
}

export const FAST_EVENT_TTL_DAYS = 30;
const pk = (userId: string) => `USER#${userId}`;

export class DynamoFastingRepo implements FastingRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async putEvent(userId: string, e: FastEvent) {
    await this.doc.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          pk: pk(userId),
          sk: `FASTEV#${e.setAt}`,
          kind: e.kind,
          at: e.at,
          setAt: e.setAt,
          ttl: Math.floor(Date.parse(e.setAt) / 1000) + FAST_EVENT_TTL_DAYS * 86_400,
        },
      }),
    );
  }

  async listEvents(userId: string, sinceIso: string) {
    const out: FastEvent[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "pk = :pk AND sk BETWEEN :a AND :b",
          ExpressionAttributeValues: { ":pk": pk(userId), ":a": `FASTEV#${sinceIso}`, ":b": "FASTEV#~" },
          ExclusiveStartKey: startKey,
        }),
      );
      for (const i of res.Items ?? []) {
        if ((i.kind === "start" || i.kind === "end") && typeof i.at === "string" && typeof i.setAt === "string") {
          out.push({ kind: i.kind, at: i.at, setAt: i.setAt });
        }
      }
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return out;
  }
}
