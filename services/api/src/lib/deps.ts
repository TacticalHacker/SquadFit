import { DateSchema } from "@calci/shared";
import { requireEnv } from "./env";
import { S3AvatarStore, type AvatarStore } from "./avatar-store";
import { DynamoFoodRepo, type FoodRepo } from "./food-repo";
import { DynamoGymRepo, type GymRepo } from "./gym-repo";
import { DynamoWorkoutRepo, type WorkoutRepo } from "./workout-repo";
import { DynamoCoachRepo, type CoachRepo } from "./coach-repo";
import { DynamoCredentialRepo, type CredentialRepo } from "./credential-repo";
import { S3PhotoStore, type PhotoStore } from "./photo-store";
import { S3SharePhotoStore, type SharePhotoStore } from "./share-photo-store";
import { DynamoProfileRepo, type ProfileRepo } from "./profile-repo";
import { DynamoWaitlistRepo, type WaitlistRepo } from "./waitlist-repo";
import { DynamoSquadRepo, type SquadRepo } from "./squad-repo";
import { DynamoActivityRepo, type ActivityRepo } from "./activity-repo";
import { DynamoHealthTokenRepo, type HealthTokenRepo } from "./health-token-repo";
import { DynamoWeightRepo, type WeightRepo } from "./weight-repo";
import { DynamoCatalogRepo, type CatalogRepo } from "./catalog-repo";
import { CognitoUserDirectory, type UserDirectory } from "./user-directory";
import { DynamoRaidRepo, type RaidRepo } from "./raid-repo";
import { DynamoLeagueRepo, type LeagueRepo } from "./league-repo";
import { DynamoProgramRepo, type ProgramRepo } from "./program-repo";
import { DynamoFastingRepo, type FastingRepo } from "./fasting-repo";
import { DynamoLabReportRepo, type LabReportRepo } from "./lab-report-repo";
import { DynamoStreakShareRepo, type StreakShareRepo } from "./streak-share-repo";

export interface Deps {
  profiles: ProfileRepo;
  workouts: WorkoutRepo;
  gym: GymRepo;
  food: FoodRepo;
  coach: CoachRepo;
  credentials: CredentialRepo;
  avatars: AvatarStore;
  photos: PhotoStore;
  /** Feature 016: photos posted with a workout day (`share-photos/`). */
  sharePhotos: SharePhotoStore;
  waitlist: WaitlistRepo;
  squad: SquadRepo;
  activity: ActivityRepo;
  healthTokens: HealthTokenRepo;
  /** Feature 014: weigh-ins (owner-only). */
  weights: WeightRepo;
  /** Feature 015: admin-managed gym exercises. Read through `getLibrary`, not directly, except in admin handlers. */
  catalog: CatalogRepo;
  /** Feature 015 Story 5: only the admin-user-post function has USER_POOL_ID and the Cognito permission. */
  users: UserDirectory;
  /** Feature 021: squad volume raids, contributions and stickers. */
  raids: RaidRepo;
  /** Feature 026: weekly league items, frozen weeks and title awards. */
  league: LeagueRepo;
  /** Feature 027: squad programs and memberships. */
  programs: ProgramRepo;
  /** Fasting tracker: manual start/end overrides (fasts are derived on read). */
  fasting: FastingRepo;
  /** Feature 039: lab reports (owner-only; read and written only through `LabReportService`, MCP only). */
  labReports: LabReportRepo;
  /** Feature 040: the member's public streak share link (hash only). */
  streakShares: StreakShareRepo;
  /** Feature 038, dev stage only: opens SquadFit Wrapped before 30 Dec (`WRAPPED_OPENS_ON`). */
  wrappedOpensOn?: string;
  now: () => Date;
}

let cached: Deps | undefined;

/** Real AWS-backed dependencies, built once per Lambda container. Tests pass fakes to `handle()` directly. */
export function getDeps(): Deps {
  // Optional on purpose: only the dev squad-raids function has it, and anything that isn't a date is ignored.
  const opensOn = DateSchema.safeParse(process.env.WRAPPED_OPENS_ON);
  cached ??= {
    ...(opensOn.success ? { wrappedOpensOn: opensOn.data } : {}),
    profiles: new DynamoProfileRepo(requireEnv("TABLE_NAME")),
    workouts: new DynamoWorkoutRepo(requireEnv("TABLE_NAME")),
    gym: new DynamoGymRepo(requireEnv("TABLE_NAME")),
    food: new DynamoFoodRepo(requireEnv("TABLE_NAME")),
    coach: new DynamoCoachRepo(requireEnv("TABLE_NAME")),
    credentials: new DynamoCredentialRepo(requireEnv("TABLE_NAME")),
    avatars: new S3AvatarStore(requireEnv("AVATAR_BUCKET")),
    photos: new S3PhotoStore(requireEnv("AVATAR_BUCKET")),
    sharePhotos: new S3SharePhotoStore(requireEnv("AVATAR_BUCKET")),
    waitlist: new DynamoWaitlistRepo(requireEnv("TABLE_NAME")),
    squad: new DynamoSquadRepo(requireEnv("TABLE_NAME")),
    activity: new DynamoActivityRepo(requireEnv("TABLE_NAME")),
    healthTokens: new DynamoHealthTokenRepo(requireEnv("TABLE_NAME")),
    weights: new DynamoWeightRepo(requireEnv("TABLE_NAME")),
    catalog: new DynamoCatalogRepo(requireEnv("TABLE_NAME")),
    raids: new DynamoRaidRepo(requireEnv("TABLE_NAME")),
    league: new DynamoLeagueRepo(requireEnv("TABLE_NAME")),
    programs: new DynamoProgramRepo(requireEnv("TABLE_NAME")),
    fasting: new DynamoFastingRepo(requireEnv("TABLE_NAME")),
    labReports: new DynamoLabReportRepo(requireEnv("TABLE_NAME")),
    streakShares: new DynamoStreakShareRepo(requireEnv("TABLE_NAME")),
    // Lazy: every other function has no USER_POOL_ID and never touches it.
    users: { create: (u, p) => new CognitoUserDirectory(requireEnv("USER_POOL_ID")).create(u, p) },
    now: () => new Date(),
  };
  return cached;
}
