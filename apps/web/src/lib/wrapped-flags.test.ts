import { afterEach, describe, expect, it, vi } from "vitest";
import { claimAutoOpen, markWrappedSeen } from "./wrapped-flags";

const phone = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const use = (localStorage: unknown) => vi.stubGlobal("window", { localStorage, dispatchEvent: () => true });

afterEach(() => vi.unstubAllGlobals());

describe("Wrapped opening by itself (feature 038)", () => {
  it("happens once per phone and member", () => {
    use(phone());
    expect(claimAutoOpen("alice")).toBe(true);
    expect(claimAutoOpen("alice")).toBe(false);
    expect(claimAutoOpen("bob")).toBe(true);
  });

  it("skips a member who already opened it", () => {
    use(phone());
    markWrappedSeen("alice");
    expect(claimAutoOpen("alice")).toBe(false);
  });

  it("never happens when the phone can't remember it", () => {
    use({
      getItem: () => null,
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(claimAutoOpen("alice")).toBe(false);
  });
});
