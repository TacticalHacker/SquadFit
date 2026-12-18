export type Stage = "dev" | "prod";

/** Every stage lives in Mumbai. Deploys and the operator CLI never guess a region from the environment. */
export const AWS_REGION = "ap-south-1";

export interface StageConfig {
  stage: Stage;
  /** Keep data on stack deletion. Always true outside dev. */
  retainData: boolean;
  /** Dev only: opens Wrapped early for device tests (feature 038). Never set for prod. */
  wrappedOpensOn?: string;
}

const configs: Record<Stage, StageConfig> = {
  dev: {
    stage: "dev",
    retainData: false,
    wrappedOpensOn: "2026-12-18",
  },
  prod: {
    stage: "prod",
    retainData: true,
  },
};

export function getStageConfig(stage: unknown): StageConfig {
  if (stage !== "dev" && stage !== "prod") {
    throw new Error(`Unknown stage "${String(stage)}". Pass -c stage=dev|prod.`);
  }
  return configs[stage];
}
