import { describe, expect, it } from "vitest";
import { DEFAULT_REST, loadRest, restLeft, saveRest } from "./rest-timer";
import { restClock } from "./plain";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("rest timer (feature 036)", () => {
  it("defaults to 1:30 and remembers a choice, off included", () => {
    const s = memory();
    expect(loadRest(s)).toBe(DEFAULT_REST);
    saveRest(s, 120);
    expect(loadRest(s)).toBe(120);
    saveRest(s, 0);
    expect(loadRest(s)).toBe(0);
  });

  it("ignores values it never offered", () => {
    const s = memory();
    s.setItem("sf:rest:v1", "45");
    expect(loadRest(s)).toBe(DEFAULT_REST);
    expect(loadRest(null)).toBe(DEFAULT_REST);
  });

  it("counts whole seconds down to zero", () => {
    expect(restLeft(10_000, 0)).toBe(10);
    expect(restLeft(10_000, 9_001)).toBe(1);
    expect(restLeft(10_000, 12_000)).toBe(0);
    expect(restClock(88)).toBe("1:28");
    expect(restClock(5)).toBe("0:05");
  });
});
