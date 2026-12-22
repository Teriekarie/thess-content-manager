import { describe, expect, it } from "vitest";
import { buildLinkedInPrompt, buildXPrompt } from "@/lib/ai/prompts";
import { CombinedDraftSchema } from "@/lib/ai/schemas";
import { X_LIMIT, withHashtags, xLength, xRow } from "@/lib/content/drafts";

const ctx = { pillars: [], bannedPhrases: ["Game-changer"] };
// Fictional sample data only.
const draft = {
  title: "Retries",
  body: "My workflow made the same record three times. The fix was boring: check first, then create.",
  thread: [],
  keywords: ["workflow automation"],
  hashtags: ["#Automation", "#NoCode", "#Extra"],
  safety_status: "clear" as const,
  safety_reasons: [],
  review_notes: "",
  needs_user_confirmation: false,
};

describe("X posts", () => {
  it("keeps at most two hashtags and marks a single post", () => {
    const row = xRow(draft, ctx);
    expect(row.platform).toBe("x");
    expect(row.hashtags).toEqual(["#Automation", "#NoCode"]);
    expect(row.format).toBe("Single post");
    expect(row.structured_content.over_limit).toBe(false);
  });
  it("flags a post that is too long for X once hashtags are added", () => {
    const row = xRow({ ...draft, body: "a".repeat(275) }, ctx);
    expect(xLength(withHashtags(row.body, row.hashtags))).toBeGreaterThan(X_LIMIT);
    expect(row.structured_content.over_limit).toBe(true);
  });
  it("keeps a thread of up to four follow-ups", () => {
    const row = xRow({ ...draft, thread: ["two", "three", "four", "five", "six"] }, ctx);
    expect(row.structured_content.thread).toHaveLength(4);
    expect(row.format).toBe("Thread of 5");
  });
  it("counts an emoji as one character", () => {
    expect(xLength("hi 🎄")).toBe(4);
  });
  it("is part of every new draft request, alongside LinkedIn and Instagram + Facebook", () => {
    expect(Object.keys(CombinedDraftSchema.shape)).toEqual(["linkedin", "instagram_facebook", "x"]);
    const prompt = buildLinkedInPrompt({ idea: "x", inputType: "thought", tone: "auto", recentTitles: [] });
    expect(prompt).toContain('in "x", write the same idea for X');
    expect(buildXPrompt("post")).toMatch(/under 280 characters/);
  });
});
