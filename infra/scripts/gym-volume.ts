import type { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { gymTotals } from "@calci/shared";
import { DynamoProfileRepo } from "../../services/api/src/lib/profile-repo";

/**
 * `pnpm admin gym volume-backfill` (features 023 and 025): stored gym figures count ticked sets only. Recomputes
 * `volumeKg`, `minutes` and `calories` on every strength entry and rewrites them where they differ, conditional on
 * `updatedAt` (a member's save in between wins). An entry with an AI adjustment (`aiNote`) keeps its minutes and
 * calories and only gets volume. Never ticks, deletes or changes a set. Safe to re-run. Prints counts only.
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
        const t = gymTotals(item.sets as { reps: number; weightKg: number; completed: boolean }[]);
        const keepAi = typeof item.aiNote === "string";
        const same = item.volumeKg === t.volumeKg && (keepAi || (item.minutes === t.minutes && item.calories === t.calories));
        if (same) continue;
        try {
          await doc.send(
            new UpdateCommand({
              TableName: table,
              Key: { pk: item.pk, sk: item.sk },
              UpdateExpression: keepAi ? "SET volumeKg = :v" : "SET volumeKg = :v, minutes = :m, calories = :c",
              ConditionExpression: "updatedAt = :u",
              ExpressionAttributeValues: {
                ":v": t.volumeKg,
                ":u": item.updatedAt,
                ...(keepAi ? {} : { ":m": t.minutes, ":c": t.calories }),
              },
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
