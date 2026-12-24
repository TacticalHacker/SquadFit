import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

/**
 * Feature 042: the member's public streak share link. At most one per member; only a SHA-256 hash of the `sfs_` id is
 * stored, so a lost link can't be shown again (the member makes a new one). Key layout:
 * specs/042-public-streak-share/spec.md ("Data").
 */
export interface StreakShare {
  shareHash: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface StreakShareRepo {
  /** The member a share hash belongs to, or null if unknown or turned off. */
  findUserId(shareHash: string): Promise<string | null>;
  get(userId: string): Promise<StreakShare | null>;
  /** Make `shareHash` the member's only share link (the previous one stops working at once). */
  issue(userId: string, shareHash: string, nowIso: string): Promise<void>;
  /** Idempotent. */
  revoke(userId: string): Promise<void>;
  /** Record that the link was read (only while it still exists). */
  touch(userId: string, nowIso: string): Promise<void>;
}

const lookupKey = (hash: string) => ({ pk: `STREAKSHARE#${hash}`, sk: "STREAKSHARE" });
const credKey = (userId: string) => ({ pk: `USER#${userId}`, sk: "STREAKSHARE" });

export class DynamoStreakShareRepo implements StreakShareRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client);
  }

  async findUserId(shareHash: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: lookupKey(shareHash) }));
    return typeof res.Item?.userId === "string" ? res.Item.userId : null;
  }

  async get(userId: string) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: credKey(userId) }));
    if (!res.Item) return null;
    return {
      shareHash: res.Item.shareHash as string,
      createdAt: res.Item.createdAt as string,
      lastUsedAt: typeof res.Item.lastUsedAt === "string" ? res.Item.lastUsedAt : null,
    };
  }

  async issue(userId: string, shareHash: string, nowIso: string) {
    const previous = await this.get(userId);
    await this.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          { Put: { TableName: this.tableName, Item: { ...lookupKey(shareHash), userId, createdAt: nowIso } } },
          { Put: { TableName: this.tableName, Item: { ...credKey(userId), shareHash, createdAt: nowIso } } },
          ...(previous && previous.shareHash !== shareHash ? [{ Delete: { TableName: this.tableName, Key: lookupKey(previous.shareHash) } }] : []),
        ],
      }),
    );
  }

  async revoke(userId: string) {
    const previous = await this.get(userId);
    if (!previous) return;
    await this.doc.send(
      new TransactWriteCommand({
        TransactItems: [
          { Delete: { TableName: this.tableName, Key: lookupKey(previous.shareHash) } },
          { Delete: { TableName: this.tableName, Key: credKey(userId) } },
        ],
      }),
    );
  }

  async touch(userId: string, nowIso: string) {
    // Only while the link still exists, so a read racing a turn-off never brings back half an item.
    try {
      await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: credKey(userId),
          UpdateExpression: "SET lastUsedAt = :now",
          ConditionExpression: "attribute_exists(pk)",
          ExpressionAttributeValues: { ":now": nowIso },
        }),
      );
    } catch (err) {
      if (!(err instanceof Error && err.name === "ConditionalCheckFailedException")) throw err;
    }
  }
}
