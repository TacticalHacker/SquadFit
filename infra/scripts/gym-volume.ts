import type { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { gymTotals } from "@calci/shared";
import { DynamoProfileRepo } from "../../services/api/src/lib/profile-repo";

/**
 * `pnpm admin gym volume-backfill` (feature 023): stored gym volume counts ticked sets only. Recomputes `volumeKg` on
 * every strength entry and rewrites it where it differs, conditional on `updatedAt` (a member's save in between wins).
 * Safe to re-run. Prints counts only, never names or sets.
 */
export async function backfillGymVolume(client: DynamoDBClient, table: string): Promise<{ members: number; checked: number; updated: number }> {
  const doc = DynamoDBDocumentClient.from(client);
  const members = await new DynamoProfileRepo(table, client).listCommunity();
  let checked = 0;
  let updated = 0;
  for (const m of members) {
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await doc.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: "pk = :pk AND begins_with(sk, :p)",
          ExpressionAttributeValues: { ":pk": `USER#${m.userId}`, ":p": "ENTRY#" },
          ExclusiveStartKey: startKey,
        }),
      );
      for (const item of res.Items ?? []) {
        if (item.kind !== "gym" || !Array.isArray(item.sets)) continue;
        checked++;
        const volumeKg = gymTotals(item.sets as { reps: number; weightKg: number; completed: boolean }[]).volumeKg;
        if (item.volumeKg === volumeKg) continue;
        try {
          await doc.send(
            new UpdateCommand({
              TableName: table,
              Key: { pk: item.pk, sk: item.sk },
              UpdateExpression: "SET volumeKg = :v",
              ConditionExpression: "updatedAt = :u",
              ExpressionAttributeValues: { ":v": volumeKg, ":u": item.updatedAt },
            }),
          );
          updated++;
        } catch (err) {
          if (!(err instanceof Error && err.name === "ConditionalCheckFailedException")) throw err;
        }
      }
      startKey = res.LastEvaluatedKey;
    } while (startKey);
  }
  return { members: members.length, checked, updated };
}
