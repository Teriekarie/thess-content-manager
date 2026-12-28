import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isAuthorisedCron } from "@/lib/auth/cron";
import { freePostingDays, limitAi, newsSlots, orderIdeas, pickVaried } from "@/lib/planning";

describe("free posting days", () => {
  const week = "2026-11-16"; // a Monday
  it("offers Tuesday, Wednesday and Thursday of an empty week", () => {
    expect(freePostingDays(week, "2026-11-16", [])).toEqual(["2026-11-17", "2026-11-18", "2026-11-19"]);
  });
  it("leaves out days that already have a post, so a second run makes no duplicates", () => {
    expect(freePostingDays(week, "2026-11-16", ["2026-11-17", "2026-11-19"])).toEqual(["2026-11-18"]);
    expect(freePostingDays(week, "2026-11-16", ["2026-11-17", "2026-11-18", "2026-11-19"])).toEqual([]);
  });
  it("leaves out days that have passed", () => {
    expect(freePostingDays(week, "2026-11-18", [])).toEqual(["2026-11-18", "2026-11-19"]);
    expect(freePostingDays(week, "2026-11-22", [])).toEqual([]); // Sunday evening: plan next week
  });
});

describe("idea order for the plan", () => {
  // Fictional sample data only.
  const ideas = [
    { id: "t1", input_type: "trending", created_at: "2026-11-10" },
    { id: "own2", input_type: "thought", created_at: "2026-11-12" },
    { id: "holiday", input_type: "event", created_at: "2026-11-09" },
    { id: "own1", input_type: "learning_note", created_at: "2026-11-11" },
  ];
  it("uses your own ideas first, oldest first, then trending ones, and never holidays", () => {
    expect(orderIdeas(ideas).map((i) => i.id)).toEqual(["own1", "own2", "t1"]);
  });
  it("puts personal suggestions before news and uses one news topic at most", () => {
    const more = [
      ...ideas,
      { id: "t2", input_type: "trending", created_at: "2026-11-13" },
      { id: "s1", input_type: "starter", created_at: "2026-11-14" },
    ];
    expect(orderIdeas(more, 1).map((i) => i.id)).toEqual(["own1", "own2", "s1", "t1"]);
  });
});

describe("scheduled job secret", () => {
  const secret = "a-long-random-secret-value";
  it("accepts only the exact secret", () => {
    expect(isAuthorisedCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorisedCron(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isAuthorisedCron(secret, secret)).toBe(false);
    expect(isAuthorisedCron(null, secret)).toBe(false);
  });
  it("lets nobody in when no secret, or a weak one, is set", () => {
    expect(isAuthorisedCron("Bearer ", "")).toBe(false);
    expect(isAuthorisedCron("Bearer undefined", undefined)).toBe(false);
    expect(isAuthorisedCron("Bearer short", "short")).toBe(false);
  });
});

describe("variety across the week", () => {
  // Fictional sample data only.
  const found = [
    { id: 1, pillar: "AI, agents & intelligent automation" },
    { id: 2, pillar: "ai, agents & intelligent automation" },
    { id: 3, pillar: "Data, analytics & business intelligence" },
    { id: 4, pillar: "Relatable technology humour" },
    { id: 5, pillar: "Career, growth & personal experiences" },
  ];
  it("picks one post per pillar instead of three on the same subject", () => {
    expect(pickVaried(found, 3, []).map((f) => f.id)).toEqual([1, 3, 4]);
  });
  it("steers away from pillars the week already covers", () => {
    expect(pickVaried(found, 2, ["AI, agents & intelligent automation"]).map((f) => f.id)).toEqual([3, 4]);
  });
  it("still fills the week when there are not enough different pillars", () => {
    const narrow = [found[0], found[1]];
    expect(pickVaried(narrow, 2, [])).toHaveLength(2);
    expect(pickVaried(found, 9, [])).toHaveLength(5);
  });
});

describe("not everything about AI", () => {
  // Fictional sample data only.
  const found = [
    { id: 1, aboutAi: true, pillar: "Industry perspectives & opinions" },
    { id: 2, aboutAi: true, pillar: "Relatable technology humour" },
    { id: 3, aboutAi: false, pillar: "Data, analytics & business intelligence" },
    { id: 4, aboutAi: true, pillar: "Career, growth & personal experiences" },
    { id: 5, aboutAi: false, pillar: "Career, growth & personal experiences" },
  ];
  it("keeps one AI topic up front and puts the other topics before the rest", () => {
    expect(limitAi(found, 1).map((f) => f.id)).toEqual([1, 3, 5, 2, 4]);
  });
  it("gives a week with one AI post when other topics exist", () => {
    const week = pickVaried(limitAi(found, 1), 3, []);
    expect(week.filter((w) => w.aboutAi)).toHaveLength(1);
  });
  it("still uses AI topics when nothing else was found", () => {
    expect(pickVaried(limitAi(found.filter((f) => f.aboutAi), 1), 3, [])).toHaveLength(3);
  });
});

describe("news in a week", () => {
  it("allows one news post when two or more days need filling, and none if one is already used", () => {
    expect(newsSlots(3, 0)).toBe(1);
    expect(newsSlots(2, 0)).toBe(1);
    expect(newsSlots(1, 0)).toBe(0);
    expect(newsSlots(3, 1)).toBe(0);
  });
});
