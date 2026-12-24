import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { DailyFastHoursSchema, DEFAULT_FASTING_SETTINGS, DEFAULT_SQUAD_SETTINGS, FastingPlanSchema, DEFAULT_STEP_SETTINGS, type FastingPlan, type FastingSettings, type FastingSettingsInput, type NutritionSharing, type StepSettings, type ProfileInput, type SquadSettings, type SquadSettingsInput } from "@calci/shared";

/** A stored profile. Key layout: see specs/001-user-accounts/data-model.md. */
export interface ProfileItem {
  userId: string;
  username: string;
  displayName: string;
  timezone: string;
  dailyCalorieTarget: number;
  dailyProteinTarget?: number;
  /** Feature 007; absent means the 75 kg default. */
  bodyWeightKg?: number;
  /** Feature 010; absent attributes mean the defaults (3 / visible / not sharing). */
  weeklyTarget?: number;
  leaderboardVisible?: boolean;
  shareBodyWeight?: boolean;
  /** Feature 011; absent = off / prompt not seen. */
  nutritionSharing?: NutritionSharing;
  nutritionPromptSeen?: boolean;
  /** Feature 023: "Show squad when I'm training" (absent = off) and whether the one-time prompt was answered. */
  showTrainingNow?: boolean;
  trainingPromptAnswered?: boolean;
  /** Feature 012; absent = 8,000 / sharing on. */
  dailyStepGoal?: number;
  shareSteps?: boolean;
  /** Feature 013; absent = the member never confirmed their calorie/protein targets (all members before 013). */
  targetsConfirmedAt?: string;
  targetsPromptDismissed?: boolean;
  /** Fasting tracker; absent = off, 16:8, no usual window time, not shown to the squad, safety note not shown. */
  fastingEnabled?: boolean;
  fastingPlan?: FastingPlan;
  /** The "daily" plan's fasting hours; absent = 16. */
  fastingDailyHours?: number;
  fastingWindowOpensAt?: string;
  showFastingToSquad?: boolean;
  fastingNoteSeen?: boolean;
  avatarKey?: string;
  createdAt: string;
  updatedAt: string;
}

/** Feature 012: a member's step settings with defaults applied. */
export function stepSettingsOf(p: Pick<ProfileItem, "dailyStepGoal" | "shareSteps">): StepSettings {
  return { dailyStepGoal: p.dailyStepGoal ?? DEFAULT_STEP_SETTINGS.dailyStepGoal, shareSteps: p.shareSteps ?? DEFAULT_STEP_SETTINGS.shareSteps };
}

/** A member's fasting tracker settings with defaults applied. */
export function fastingSettingsOf(
  p: Pick<ProfileItem, "fastingEnabled" | "fastingPlan" | "fastingDailyHours" | "fastingWindowOpensAt" | "showFastingToSquad" | "fastingNoteSeen">,
): FastingSettings {
  return {
    enabled: p.fastingEnabled ?? DEFAULT_FASTING_SETTINGS.enabled,
    plan: p.fastingPlan ?? DEFAULT_FASTING_SETTINGS.plan,
    dailyHours: p.fastingDailyHours ?? DEFAULT_FASTING_SETTINGS.dailyHours,
    windowOpensAt: p.fastingWindowOpensAt ?? DEFAULT_FASTING_SETTINGS.windowOpensAt,
    showToSquad: p.showFastingToSquad ?? DEFAULT_FASTING_SETTINGS.showToSquad,
    noteSeen: p.fastingNoteSeen ?? DEFAULT_FASTING_SETTINGS.noteSeen,
  };
}

/** A member's squad settings with defaults applied. */
export function squadSettingsOf(p: Pick<ProfileItem, "weeklyTarget" | "leaderboardVisible" | "shareBodyWeight" | "nutritionSharing" | "showTrainingNow">): SquadSettings {
  return {
    weeklyTarget: p.weeklyTarget ?? DEFAULT_SQUAD_SETTINGS.weeklyTarget,
    leaderboardVisible: p.leaderboardVisible ?? DEFAULT_SQUAD_SETTINGS.leaderboardVisible,
    shareBodyWeight: p.shareBodyWeight ?? DEFAULT_SQUAD_SETTINGS.shareBodyWeight,
    nutritionSharing: p.nutritionSharing ?? DEFAULT_SQUAD_SETTINGS.nutritionSharing,
    showTrainingNow: p.showTrainingNow ?? DEFAULT_SQUAD_SETTINGS.showTrainingNow,
  };
}

export class ProfileMissingError extends Error {
  constructor() {
    super("Profile does not exist");
  }
}

export interface ProfileRepo {
  get(userId: string): Promise<ProfileItem | null>;
  /** Create on first call (joins the community), otherwise update editable fields. `createdAt` never changes. */
  upsert(userId: string, username: string, input: ProfileInput, nowIso: string): Promise<ProfileItem>;
  /** Update only the given targets (protein null clears it). Returns null if there is no profile. */
  setTargets(
    userId: string,
    targets: { dailyCalorieTarget?: number; dailyProteinTarget?: number | null },
    nowIso: string,
  ): Promise<ProfileItem | null>;
  /** Feature 013: hide the "Set your daily goals" prompt (targets stay unconfirmed). Returns null if there is no profile. */
  dismissTargetsPrompt(userId: string, nowIso: string): Promise<ProfileItem | null>;
  /** Feature 010: save the three squad settings. Returns null if there is no profile. */
  setSquadSettings(userId: string, settings: SquadSettingsInput, nowIso: string): Promise<ProfileItem | null>;
  /** Feature 012: save the step goal and "Share my steps". Returns null if there is no profile. */
  setStepSettings(userId: string, settings: StepSettings, nowIso: string): Promise<ProfileItem | null>;
  /** Fasting tracker settings; turning it on marks the safety note seen. Returns null if there is no profile. */
  setFastingSettings(userId: string, settings: FastingSettingsInput, nowIso: string): Promise<ProfileItem | null>;
  /** Feature 014: the profile body weight follows the latest weight entry. Returns null if there is no profile. */
  setBodyWeight(userId: string, kg: number, nowIso: string): Promise<ProfileItem | null>;
  /** Set or clear the avatar key; returns the previous key. Throws ProfileMissingError if no profile. */
  setAvatarKey(userId: string, key: string | null, nowIso: string): Promise<string | null>;
  /** Everyone with a completed profile, in join order. */
  listCommunity(): Promise<ProfileItem[]>;
}

const pk = (userId: string) => `USER#${userId}`;

function fromItem(item: Record<string, unknown>): ProfileItem {
  return {
    userId: item.userId as string,
    username: item.username as string,
    displayName: item.displayName as string,
    timezone: item.timezone as string,
    dailyCalorieTarget: item.dailyCalorieTarget as number,
    ...(typeof item.dailyProteinTarget === "number" ? { dailyProteinTarget: item.dailyProteinTarget } : {}),
    ...(typeof item.bodyWeightKg === "number" ? { bodyWeightKg: item.bodyWeightKg } : {}),
    ...(typeof item.weeklyTarget === "number" ? { weeklyTarget: item.weeklyTarget } : {}),
    ...(typeof item.leaderboardVisible === "boolean" ? { leaderboardVisible: item.leaderboardVisible } : {}),
    ...(typeof item.shareBodyWeight === "boolean" ? { shareBodyWeight: item.shareBodyWeight } : {}),
    ...(item.nutritionSharing === "totals" || item.nutritionSharing === "meals" || item.nutritionSharing === "off" ? { nutritionSharing: item.nutritionSharing } : {}),
    ...(typeof item.nutritionPromptSeen === "boolean" ? { nutritionPromptSeen: item.nutritionPromptSeen } : {}),
    ...(typeof item.showTrainingNow === "boolean" ? { showTrainingNow: item.showTrainingNow } : {}),
    ...(typeof item.trainingPromptAnswered === "boolean" ? { trainingPromptAnswered: item.trainingPromptAnswered } : {}),
    ...(typeof item.dailyStepGoal === "number" ? { dailyStepGoal: item.dailyStepGoal } : {}),
    ...(typeof item.shareSteps === "boolean" ? { shareSteps: item.shareSteps } : {}),
    ...(typeof item.targetsConfirmedAt === "string" ? { targetsConfirmedAt: item.targetsConfirmedAt } : {}),
    ...(typeof item.targetsPromptDismissed === "boolean" ? { targetsPromptDismissed: item.targetsPromptDismissed } : {}),
    ...(typeof item.fastingEnabled === "boolean" ? { fastingEnabled: item.fastingEnabled } : {}),
    ...(FastingPlanSchema.safeParse(item.fastingPlan).success ? { fastingPlan: item.fastingPlan as FastingPlan } : {}),
    ...(DailyFastHoursSchema.safeParse(item.fastingDailyHours).success ? { fastingDailyHours: item.fastingDailyHours as number } : {}),
    ...(typeof item.fastingWindowOpensAt === "string" ? { fastingWindowOpensAt: item.fastingWindowOpensAt } : {}),
    ...(typeof item.showFastingToSquad === "boolean" ? { showFastingToSquad: item.showFastingToSquad } : {}),
    ...(typeof item.fastingNoteSeen === "boolean" ? { fastingNoteSeen: item.fastingNoteSeen } : {}),
    ...(typeof item.avatarKey === "string" ? { avatarKey: item.avatarKey } : {}),
    createdAt: item.createdAt as string,
    updatedAt: item.updatedAt as string,
  };
}

export class DynamoProfileRepo implements ProfileRepo {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async get(userId: string) {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: { pk: pk(userId), sk: "PROFILE" } }),
    );
    return res.Item ? fromItem(res.Item) : null;
  }

  async upsert(userId: string, username: string, input: ProfileInput, nowIso: string) {
    // if_not_exists keeps createdAt/gsi keys stable after the first write, atomically.
    const protein = input.dailyProteinTarget ?? null;
    const weight = input.bodyWeightKg;
    // Protein: absent or null clears it (feature 004). Body weight: null clears, absent keeps it (feature 007).
    const removes = [...(protein === null ? ["dailyProteinTarget"] : []), ...(weight === null ? ["bodyWeightKg"] : [])];
    const res = await this.doc.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { pk: pk(userId), sk: "PROFILE" },
        UpdateExpression:
          "SET userId = :uid, username = :un, displayName = :dn, #tz = :tz, dailyCalorieTarget = :t, updatedAt = :now, targetsConfirmedAt = :now, " +
          "createdAt = if_not_exists(createdAt, :now), gsi1pk = :community, gsi1sk = if_not_exists(gsi1sk, :gsi1sk)" +
          (protein === null ? "" : ", dailyProteinTarget = :pt") +
          (typeof weight === "number" ? ", bodyWeightKg = :bw" : "") +
          (removes.length ? ` REMOVE ${removes.join(", ")}` : ""),
        ExpressionAttributeNames: { "#tz": "timezone" },
        ExpressionAttributeValues: {
          ":uid": userId,
          ":un": username,
          ":dn": input.displayName,
          ":tz": input.timezone,
          ":t": input.dailyCalorieTarget,
          ":now": nowIso,
          ":community": "COMMUNITY",
          ":gsi1sk": `JOINED#${nowIso}#${userId}`,
          ...(protein === null ? {} : { ":pt": protein }),
          ...(typeof weight === "number" ? { ":bw": weight } : {}),
        },
        ReturnValues: "ALL_NEW",
      }),
    );
    return fromItem(res.Attributes ?? {});
  }

  async setTargets(
    userId: string,
    targets: { dailyCalorieTarget?: number; dailyProteinTarget?: number | null },
    nowIso: string,
  ) {
    // Feature 013: saving targets (prompt, Settings or the AI agent) confirms them.
    const sets = ["updatedAt = :now", "targetsConfirmedAt = :now"];
    const removes: string[] = [];
    const values: Record<string, unknown> = { ":now": nowIso };
    if (targets.dailyCalorieTarget !== undefined) {
      sets.push("dailyCalorieTarget = :cal");
      values[":cal"] = targets.dailyCalorieTarget;
    }
    if (targets.dailyProteinTarget === null) removes.push("dailyProteinTarget");
    else if (targets.dailyProteinTarget !== undefined) {
      sets.push("dailyProteinTarget = :pt");
      values[":pt"] = targets.dailyProteinTarget;
    }
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression: `SET ${sets.join(", ")}${removes.length ? ` REMOVE ${removes.join(", ")}` : ""}`,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async dismissTargetsPrompt(userId: string, nowIso: string) {
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression: "SET targetsPromptDismissed = :t, updatedAt = :now",
          ExpressionAttributeValues: { ":t": true, ":now": nowIso },
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async setSquadSettings(userId: string, settings: SquadSettingsInput, nowIso: string) {
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression:
            "SET weeklyTarget = :w, leaderboardVisible = :v, shareBodyWeight = :s, updatedAt = :now" +
            (settings.nutritionSharing ? ", nutritionSharing = :n" : "") +
            (settings.nutritionSharing || settings.dismissPrompt ? ", nutritionPromptSeen = :t" : "") +
            (settings.showTrainingNow !== undefined ? ", showTrainingNow = :tn" : "") +
            (settings.trainingPromptAnswered ? ", trainingPromptAnswered = :ta" : ""),
          ExpressionAttributeValues: {
            ":w": settings.weeklyTarget,
            ":v": settings.leaderboardVisible,
            ":s": settings.shareBodyWeight,
            ":now": nowIso,
            ...(settings.nutritionSharing ? { ":n": settings.nutritionSharing } : {}),
            ...(settings.nutritionSharing || settings.dismissPrompt ? { ":t": true } : {}),
            ...(settings.showTrainingNow !== undefined ? { ":tn": settings.showTrainingNow } : {}),
            ...(settings.trainingPromptAnswered ? { ":ta": true } : {}),
          },
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async setStepSettings(userId: string, settings: StepSettings, nowIso: string) {
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression: "SET dailyStepGoal = :g, shareSteps = :s, updatedAt = :now",
          ExpressionAttributeValues: { ":g": settings.dailyStepGoal, ":s": settings.shareSteps, ":now": nowIso },
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async setFastingSettings(userId: string, settings: FastingSettingsInput, nowIso: string) {
    const opens = settings.windowOpensAt;
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression:
            "SET fastingEnabled = :e, fastingPlan = :p, showFastingToSquad = :s, updatedAt = :now" +
            (settings.enabled ? ", fastingNoteSeen = :t" : "") +
            (settings.dailyHours !== undefined ? ", fastingDailyHours = :d" : "") +
            (opens ? ", fastingWindowOpensAt = :o" : " REMOVE fastingWindowOpensAt"),
          ExpressionAttributeValues: {
            ":e": settings.enabled,
            ":p": settings.plan,
            ":s": settings.showToSquad,
            ":now": nowIso,
            ...(settings.enabled ? { ":t": true } : {}),
            ...(settings.dailyHours !== undefined ? { ":d": settings.dailyHours } : {}),
            ...(opens ? { ":o": opens } : {}),
          },
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async setBodyWeight(userId: string, kg: number, nowIso: string) {
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression: "SET bodyWeightKg = :bw, updatedAt = :now",
          ExpressionAttributeValues: { ":bw": kg, ":now": nowIso },
          ReturnValues: "ALL_NEW",
        }),
      );
      return fromItem(res.Attributes ?? {});
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }

  async setAvatarKey(userId: string, key: string | null, nowIso: string) {
    try {
      const res = await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { pk: pk(userId), sk: "PROFILE" },
          ConditionExpression: "attribute_exists(pk)",
          UpdateExpression: key ? "SET avatarKey = :k, updatedAt = :now" : "REMOVE avatarKey SET updatedAt = :now",
          ExpressionAttributeValues: key ? { ":k": key, ":now": nowIso } : { ":now": nowIso },
          ReturnValues: "UPDATED_OLD",
        }),
      );
      return typeof res.Attributes?.avatarKey === "string" ? res.Attributes.avatarKey : null;
    } catch (err) {
      if (err instanceof Error && err.name === "ConditionalCheckFailedException") throw new ProfileMissingError();
      throw err;
    }
  }

  async listCommunity() {
    const items: ProfileItem[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: "gsi1",
          KeyConditionExpression: "gsi1pk = :c",
          ExpressionAttributeValues: { ":c": "COMMUNITY" },
          ExclusiveStartKey: startKey,
        }),
      );
      items.push(...(res.Items ?? []).map(fromItem));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return items;
  }
}
