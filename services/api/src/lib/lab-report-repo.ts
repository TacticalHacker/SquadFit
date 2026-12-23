import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, type QueryCommandOutput } from "@aws-sdk/lib-dynamodb";
import type { BiomarkerKey, MarkerReading } from "@calci/shared";

/**
 * Feature 039: one lab report (one blood draw) of one member. Key `USER#<sub>` / `LABREPORT#<date>`, holding only the
 * markers that report has (specs/039-lab-biomarkers/data-model.md). No GSI attributes, so no squad, feed or board
 * query can reach it; every read is a key query on the owner's own partition.
 */
export interface LabReportItem {
  userId: string;
  date: string;
  markers: Partial<Record<BiomarkerKey, MarkerReading>>;
  createdAt: string;
  updatedAt: string;
}

export interface LabReportRepo {
  get(userId: string, date: string): Promise<LabReportItem | null>;
  /**
   * Writes the whole report. `expectedUpdatedAt` null = only if no report exists for that date; otherwise only if the
   * stored report still has that `updatedAt`. Returns false when the condition failed (someone else wrote first).
   */
  save(item: LabReportItem, expectedUpdatedAt: string | null): Promise<boolean>;
  /** Idempotent; only ever touches the caller's partition. */
  delete(userId: string, date: string): Promise<void>;
  /** Every report of the member, oldest first. */
  list(userId: string): Promise<LabReportItem[]>;
}

const PREFIX = "LABREPORT#";
const pk = (userId: string) => `USER#${userId}`;
const sk = (date: string) => `${PREFIX}${date}`;

const isConditionFailure = (err: unknown) => err instanceof Error && err.name === "ConditionalCheckFailedException";

const fromItem = (i: Record<string, unknown>): LabReportItem => ({
  userId: i.userId as string,
  date: i.date as string,
  markers: (i.markers ?? {}) as Partial<Record<BiomarkerKey, MarkerReading>>,
  createdAt: i.createdAt as string,
  updatedAt: i.updatedAt as string,
});

export class DynamoLabReportRepo implements LabReportRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async get(userId: string, date: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { pk: pk(userId), sk: sk(date) } }));
    return res.Item ? fromItem(res.Item) : null;
  }

  async save(item: LabReportItem, expectedUpdatedAt: string | null) {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { pk: pk(item.userId), sk: sk(item.date), ...item },
          ...(expectedUpdatedAt === null
            ? { ConditionExpression: "attribute_not_exists(sk)" }
            : { ConditionExpression: "updatedAt = :prev", ExpressionAttributeValues: { ":prev": expectedUpdatedAt } }),
        }),
      );
      return true;
    } catch (err) {
      if (isConditionFailure(err)) return false;
      throw err;
    }
  }

  async delete(userId: string, date: string) {
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { pk: pk(userId), sk: sk(date) } }));
  }

  async list(userId: string) {
    const out: LabReportItem[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res: QueryCommandOutput = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :p)",
          ExpressionAttributeValues: { ":pk": pk(userId), ":p": PREFIX },
          ExclusiveStartKey: start,
        }),
      );
      out.push(...(res.Items ?? []).map(fromItem));
      start = res.LastEvaluatedKey;
    } while (start);
    return out;
  }
}
