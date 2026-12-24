import { describe, expect, it } from "vitest";
import { PublicStreakSchema } from "../src/contracts/public";
import { generateHealthToken, generateStreakShareId, generateToken, parseStreakShareId } from "../src/domain/ai-credential";

describe("streak share ids (feature 042)", () => {
  it("generates sfs_ + 43 base64url chars, unique each time", () => {
    const a = generateStreakShareId();
    expect(a).toMatch(/^sfs_[A-Za-z0-9_-]{43}$/);
    expect(generateStreakShareId()).not.toBe(a);
  });

  it("parses only share ids, never AI keys, Health tokens or other text", () => {
    const id = generateStreakShareId();
    expect(parseStreakShareId(id)).toBe(id);
    expect(parseStreakShareId(generateToken())).toBeNull();
    expect(parseStreakShareId(generateHealthToken())).toBeNull();
    expect(parseStreakShareId(`${id}x`)).toBeNull();
    expect(parseStreakShareId("user-1")).toBeNull();
    expect(parseStreakShareId(undefined)).toBeNull();
  });
});

describe("PublicStreakSchema (feature 042)", () => {
  it("allows exactly the streak and the latest workout date", () => {
    expect(PublicStreakSchema.parse({ streak: 12, lastWorkoutDate: "2026-12-23" })).toEqual({ streak: 12, lastWorkoutDate: "2026-12-23" });
    expect(PublicStreakSchema.parse({ streak: 0, lastWorkoutDate: null })).toEqual({ streak: 0, lastWorkoutDate: null });
    expect(() => PublicStreakSchema.parse({ streak: 3, lastWorkoutDate: null, displayName: "Someone" })).toThrow();
    expect(() => PublicStreakSchema.parse({ streak: -1, lastWorkoutDate: null })).toThrow();
  });
});
