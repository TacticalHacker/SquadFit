import type { AiKeyIssued, AiKeyStatus } from "@calci/shared";
import { generateToken, hashToken } from "@calci/shared/ai-credential";
import type { CredentialRepo } from "./credential-repo";

/** Feature 043: a member manages their own AI key (`sfk_`, feature 004). Only its hash is stored; never log the key. */
export class AiKeyService {
  constructor(
    private readonly credentials: CredentialRepo,
    private readonly now: () => Date,
  ) {}

  async status(userId: string): Promise<AiKeyStatus> {
    const cred = await this.credentials.get(userId);
    return { key: cred ? { createdAt: cred.createdAt } : null };
  }

  /** Any earlier key stops working at once. The returned key can't be read again. */
  async issue(userId: string): Promise<AiKeyIssued> {
    const key = generateToken();
    const createdAt = this.now().toISOString();
    await this.credentials.issue(userId, hashToken(key), createdAt);
    return { key, createdAt };
  }

  /** Idempotent. */
  async revoke(userId: string): Promise<void> {
    await this.credentials.revoke(userId);
  }
}
