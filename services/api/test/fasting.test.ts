import { describe, expect, it } from "vitest";
import { zonedInstant } from "@calci/shared";
import { handle as targets } from "../src/handlers/me-targets-put";
import { handle as foodGet } from "../src/handlers/food-get";
import { handle as foodPost } from "../src/handlers/food-entry-post";
import { handle as pulse } from "../src/handlers/squad-pulse-get";
import { makeDeps, makeEvent, parse, seedProfile } from "./fakes";

type C = ReturnType<typeof makeDeps>;
const TZ = "Asia/Kolkata";
const at = (date: string, time: string) => zonedInstant(date, time, TZ);
const put = (c: C, body: unknown, sub = "user-1") => targets(makeEvent({ sub, body }), c.deps).then(parse);
const view = (c: C, sub = "user-1") => foodGet(makeEvent({ sub }), c.deps).then(parse);
const eat = (c: C, date: string, name = "Dal rice", calories = 450) =>
  foodPost(makeEvent({ body: { kind: "typed", meal: "lunch", name, calories }, pathParameters: { date } }), c.deps).then(parse);
const on = { fasting: { enabled: true, plan: "16:8", windowOpensAt: "12:30", showToSquad: false } };

const setup = async (now = at("2026-12-09", "20:00")) => {
  const c = makeDeps(now);
  await seedProfile(c.profiles);
  await seedProfile(c.profiles, "user-2", TZ, "bob");
  return c;
};

describe("fasting tracker", () => {
  it("is off by default; turning it on saves the plan and marks the safety note seen", async () => {
    const c = await setup();
    expect((await view(c)).body.fasting).toBeNull();
    const r = await put(c, on);
    expect(r.status).toBe(200);
    expect(r.body.profile.fasting).toEqual({ enabled: true, plan: "16:8", dailyHours: 16, windowOpensAt: "12:30", showToSquad: false, noteSeen: true });
    expect((await view(c)).body.fasting).toMatchObject({ phase: "unknown", plan: "16:8" });
  });

  it("a meal ends the running fast and opens the window; the evening meal starts the next one", async () => {
    const c = await setup();
    await put(c, on);
    await eat(c, "2026-12-09");
    c.setNow(at("2026-12-10", "10:20"));
    expect((await view(c)).body.fasting).toMatchObject({ phase: "fasting", startAt: at("2026-12-09", "20:00"), opensAt: at("2026-12-10", "12:30") });
    c.setNow(at("2026-12-10", "12:40"));
    expect((await eat(c, "2026-12-10")).body.fasting).toMatchObject({ phase: "window", closesAt: at("2026-12-10", "20:30"), last7Hit: 1 });
    // Black coffee during the window changes nothing; water while fasting doesn't end it.
    c.setNow(at("2026-12-10", "22:00"));
    await eat(c, "2026-12-10", "Water", 0);
    expect((await view(c)).body.fasting).toMatchObject({ phase: "fasting", startAt: at("2026-12-10", "12:40") });
  });

  it("manual start (edited time) and end; refused when off or outside 24 h", async () => {
    const c = await setup(at("2026-12-10", "08:00"));
    expect((await put(c, { fast: "start" })).body.error.code).toBe("FASTING_OFF");
    await put(c, on);
    expect((await put(c, { fast: "start", at: at("2026-12-08", "07:00") })).status).toBe(400);
    expect((await put(c, { fast: "start", at: at("2026-12-09", "19:30") })).status).toBe(200);
    expect((await view(c)).body.fasting).toMatchObject({ phase: "fasting", startAt: at("2026-12-09", "19:30"), source: "manual" });
    c.setNow(at("2026-12-10", "11:00"));
    await put(c, { fast: "end" });
    expect((await view(c)).body.fasting).toMatchObject({ phase: "window", closesAt: at("2026-12-10", "19:00") });
  });

  it("the squad marker shows only with both settings on, after the plan is reached", async () => {
    const c = await setup();
    await put(c, { fasting: { ...on.fasting, showToSquad: true } });
    await eat(c, "2026-12-09");
    c.setNow(at("2026-12-10", "13:00"));
    const marker = async (show: boolean) => {
      await put(c, { fasting: { ...on.fasting, showToSquad: show } });
      const r = await pulse(makeEvent({ sub: "user-2", username: "bob" }), c.deps).then(parse);
      return r.body.members.find((m: { userId: string }) => m.userId === "user-1").fastingToday;
    };
    expect(await marker(true)).toBe(true);
    expect(await marker(false)).toBe(false);
  });

  it("saves 13:11 and a Daily fast with the member's own hours; hours outside 12–20 are refused", async () => {
    const c = await setup();
    let r = await put(c, { fasting: { ...on.fasting, plan: "13:11" } });
    expect(r.body.profile.fasting).toMatchObject({ plan: "13:11", dailyHours: 16 });
    r = await put(c, { fasting: { ...on.fasting, plan: "daily", dailyHours: 18 } });
    expect(r.body.profile.fasting).toMatchObject({ plan: "daily", dailyHours: 18 });
    // Absent hours keep the saved ones (older clients send none).
    r = await put(c, { fasting: { ...on.fasting, plan: "16:8" } });
    expect(r.body.profile.fasting).toMatchObject({ plan: "16:8", dailyHours: 18 });
    expect((await put(c, { fasting: { ...on.fasting, plan: "daily", dailyHours: 21 } })).status).toBe(400);
    expect((await put(c, { fasting: { ...on.fasting, plan: "daily", dailyHours: 11 } })).status).toBe(400);
  });

  it("a Daily fast counts for the day it started, even when it ends the next day", async () => {
    const c = await setup();
    await put(c, { fasting: { enabled: true, plan: "daily", dailyHours: 18, windowOpensAt: null, showToSquad: false } });
    await eat(c, "2026-12-09"); // 20:00 on 9 Dec starts the fast
    c.setNow(at("2026-12-10", "14:10"));
    expect((await view(c)).body.fasting).toMatchObject({ plan: "daily", fastHours: 18, eatHours: 6, phase: "fasting", startAt: at("2026-12-09", "20:00") });
    const r = await eat(c, "2026-12-10"); // 18 h 10 m: ends it
    expect(r.body.fasting).toMatchObject({ phase: "window", last7Hit: 1 });
  });
});
