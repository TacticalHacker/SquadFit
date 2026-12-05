import { z } from "zod";
import { DateSchema } from "../domain/day";
import { BIG3_LIFT_IDS } from "../domain/squad";
import { RECORD_IDS } from "../domain/boards";
import { SquadMemberSchema } from "./squad";

/** Feature 013 API shapes. See specs/013-squad-v2/contracts/api.md. All strict (constitution VI). */

export const ClubSchema = z.enum(["club225", "club300", "club400", "club450", "club500"]);
export type Club = z.infer<typeof ClubSchema>;

export const REACTION_TYPES = ["fire", "muscle", "crown"] as const;
export const ReactionTypeSchema = z.enum(REACTION_TYPES);
export type ReactionType = z.infer<typeof ReactionTypeSchema>;
const ReactionCount = z.strictObject({ count: z.number().int().min(0), mine: z.boolean() });
export const ReactionsSchema = z.strictObject({ fire: ReactionCount, muscle: ReactionCount, crown: ReactionCount });
export type Reactions = z.infer<typeof ReactionsSchema>;
export const ReactionResultSchema = z.strictObject({ reactions: ReactionsSchema });

export const HallOfFameSchema = z.strictObject({
  records: z.array(
    z.strictObject({
      id: z.enum(RECORD_IDS),
      holder: SquadMemberSchema.nullable(),
      club: ClubSchema.nullable(),
      value: z.number(),
      liftName: z.string().nullable(),
      date: DateSchema.nullable(),
      month: z.string().nullable(),
    }),
  ),
});
export type HallOfFame = z.infer<typeof HallOfFameSchema>;

/** For tests and copy: the Big 3 is these lifts. */
export const BIG3_IDS = BIG3_LIFT_IDS;
