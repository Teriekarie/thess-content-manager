import { describe, expect, it } from "vitest";
import { estimateCost } from "@/lib/ai/pricing";
import { buildLinkedInPrompt, buildSystemPrompt, buildVoiceGuidePrompt } from "@/lib/ai/prompts";
import { LinkedInDraftSchema } from "@/lib/ai/schemas";
import { linkedInRow, matchPillar } from "@/lib/content/drafts";
import {
  buildLearningNote,
  eventKey,
  normaliseHandle,
  findBannedPhrases,
  normaliseHashtags,
  parseLines,
} from "@/lib/content/text";

const brand = {
  positioning: "AI, Automation & Data Solutions",
  bio: "",
  audience: ["Recruiters"],
  pillars: ["Building in public & experiments", "Relatable technology humour"],
  keywords: ["Workflow automation"],
  bannedPhrases: ["Game-changer", "Delve into"],
  voiceGuide: null,
};

// Fictional sample data only.
const draft = {
  title: "Retries and duplicates",
  hook: "My workflow made the same record three times.",
  body: "My workflow made the same record three times.\n\nHere is what I changed.",
  alt_hooks: ["One", "Two", "Three"],
  cta: null,
  pillar: "building in public",
  objective: "Show practical work",
  tone: "Light",
  length: "short" as const,
  format: "Text post",
  format_reason: "One idea.",
  keywords: ["workflow automation"],
  hashtags: ["#Automation", "automation", "No Code", ""],
  clarifying_question: null,
  safety_status: "clear" as const,
  safety_reasons: [],
  review_notes: "",
  needs_user_confirmation: false,
};

describe("text helpers", () => {
  it("turns lines into a clean list without blanks or repeats", () => {
    expect(parseLines(" a \n\nB\na\n")).toEqual(["a", "B"]);
  });
  it("tidies hashtags", () => {
    expect(normaliseHashtags(["#Automation", "automation", "No Code", ""])).toEqual([
      "#Automation",
      "#NoCode",
    ]);
  });
  it("spots banned phrases whatever the capitals", () => {
    expect(findBannedPhrases("This is a GAME-CHANGER.", brand.bannedPhrases)).toEqual(["Game-changer"]);
    expect(findBannedPhrases("A calm sentence.", brand.bannedPhrases)).toEqual([]);
  });
  it("builds a learning note from the filled-in boxes only", () => {
    expect(
      buildLearningNote([
        { label: "Blockers", value: " duplicates " },
        { label: "Open questions", value: "" },
      ]),
    ).toBe("Blockers:\nduplicates");
  });
});

describe("draft handling", () => {
  it("accepts a well-formed AI answer and rejects a malformed one", () => {
    expect(LinkedInDraftSchema.safeParse(draft).success).toBe(true);
    expect(LinkedInDraftSchema.safeParse({ ...draft, body: undefined }).success).toBe(false);
    expect(LinkedInDraftSchema.safeParse({ ...draft, safety_status: "fine" }).success).toBe(false);
  });
  it("matches the pillar to the saved list", () => {
    expect(matchPillar("building in public", brand.pillars)).toBe("Building in public & experiments");
  });
  it("prepares the saved row: two hooks, tidy hashtags, saved pillar", () => {
    const row = linkedInRow(draft, brand);
    expect(row.alt_hooks).toEqual(["One", "Two"]);
    expect(row.hashtags).toEqual(["#Automation", "#NoCode"]);
    expect(row.pillar).toBe("Building in public & experiments");
    expect(row.platform).toBe("linkedin");
    expect(row.structured_content.banned_found).toEqual([]);
  });
  it("flags a banned phrase that slipped into a draft", () => {
    const row = linkedInRow({ ...draft, body: "Let us delve into retries." }, brand);
    expect(row.structured_content.banned_found).toEqual(["Delve into"]);
  });
});

describe("prompts", () => {
  it("tells the writer the banned phrases, pillars and the no-invention rule", () => {
    const system = buildSystemPrompt(brand);
    expect(system).toContain("Game-changer");
    expect(system).toContain("Relatable technology humour");
    expect(system).toMatch(/Never invent anecdotes/);
  });
  it("uses the approved voice guide when there is one", () => {
    expect(buildSystemPrompt({ ...brand, voiceGuide: "Short sentences. Dry humour." })).toContain(
      "Dry humour",
    );
  });
  it("passes the idea and tone to the writer", () => {
    const prompt = buildLinkedInPrompt({
      idea: "Dashboards nobody opens",
      inputType: "thought",
      tone: "funny",
      recentTitles: [],
    });
    expect(prompt).toContain("Dashboards nobody opens");
    expect(prompt).toContain("light and funny");
    expect(prompt).toContain("Instagram and Facebook");
    const hinted = buildLinkedInPrompt({
      idea: "x",
      inputType: "trending",
      tone: "auto",
      recentTitles: [],
      pillarHint: { prefer: "Relatable technology humour", avoid: ["Data, analytics & business intelligence"] },
    });
    expect(hinted).toContain('for the pillar "Relatable technology humour"');
    expect(hinted).toContain("Data, analytics & business intelligence");
    expect(hinted).toMatch(/Never force a pillar/);
  });
  it("marks style references as not the author's words", () => {
    expect(buildVoiceGuidePrompt(["mine"], ["theirs"])).toMatch(/Never copy sentences/);
  });
});

describe("cost estimate", () => {
  it("prices known models and admits when it does not know", () => {
    expect(estimateCost("claude-opus-5-5", 1_000_000, 1_000_000)).toBe(24);
    expect(estimateCost("claude-haiku-5-5", 3000, 2000)).toBeCloseTo(0.0013, 6);
    expect(estimateCost("some-other-model", 1000, 1000)).toBeNull();
  });
});

describe("handles and occasions", () => {
  it("tidies a handle to one leading @", () => {
    expect(normaliseHandle("teriekarie")).toBe("@teriekarie");
    expect(normaliseHandle(" @@terie karie! ")).toBe("@teriekarie");
    expect(normaliseHandle("")).toBe("");
  });
  it("treats the same occasion on the same day as one", () => {
    expect(eventKey("2026-12-25", "Christmas Day (Nigerian public holiday)")).toBe(
      eventKey("2026-12-25", "Christmas Day"),
    );
    expect(eventKey("2026-12-25", "Christmas Day")).not.toBe(eventKey("2026-12-26", "Christmas Day"));
    expect(eventKey("2026-12-10", "Human Rights Day")).not.toBe(eventKey("2026-12-10", "Nobel Prize Day"));
  });
});

import { buildSocialRevisionPrompt, revisionBlock } from "@/lib/ai/prompts";

describe("change requests", () => {
  it("puts her instructions last in the LinkedIn request and lets them outrank the style rules", () => {
    const prompt = buildLinkedInPrompt({
      idea: "Weekend binge plans",
      inputType: "thought",
      tone: "funny",
      recentTitles: ["Something else"],
      revision: { currentPost: "Dashboards closed. Binge time.", answer: "less about work, it's the weekend" },
    });
    expect(prompt.trim().endsWith("Set clarifying_question to null unless something essential is still missing.")).toBe(true);
    expect(prompt).toContain("<author_instructions>\nless about work, it's the weekend\n</author_instructions>");
    expect(prompt).toMatch(/even where the general rules say otherwise/);
    expect(prompt).toMatch(/do not hand back near-identical wording/);
    expect(prompt).toContain("Apply the same changes to the Instagram and Facebook caption and the X post.");
  });
  it("works without a question, and still keeps the no-invention rule", () => {
    const block = revisionBlock({ currentPost: "Post", answer: "add the theme of the day" });
    expect(block).not.toContain("You asked the author");
    expect(block).toMatch(/never invent facts/);
  });
  it("can change an Instagram + Facebook caption on its own", () => {
    expect(buildSocialRevisionPrompt("Caption", "shorter please")).toContain("shorter please");
  });
});

describe("standalone, global posts", () => {
  const brand = {
    positioning: "AI, Automation & Data Solutions", bio: "", audience: [], pillars: [], keywords: ["AI automation"],
    bannedPhrases: [], voiceGuide: null,
  };
  it("never tells the writer she is in Nigeria, and asks for global greetings", () => {
    const system = buildSystemPrompt(brand);
    expect(system).not.toContain("Based in Nigeria");
    expect(system).toMatch(/Greetings are global, never "from Nigeria"/);
  });
  it("keeps posts on their own subject instead of adding AI or automation", () => {
    const system = buildSystemPrompt(brand);
    expect(system).toMatch(/Every post stands on its own/);
    expect(system).toMatch(/Personal, seasonal and general posts need no search keywords/);
  });
  it("writes holiday posts about the occasion, without a work twist", () => {
    const prompt = buildLinkedInPrompt({ idea: "Boxing Day", inputType: "event", tone: "auto", recentTitles: [] });
    expect(prompt).toMatch(/Do not bring in work, AI, automation/);
    expect(prompt).toMatch(/do not mention any country/);
  });
});

import { buildStarterIdeasPrompt, seasonNote } from "@/lib/ai/prompts";

describe("personal, seasonal posts", () => {
  it("knows the year-end and New Year season", () => {
    expect(seasonNote("2026-12-28")).toMatch(/New Year/);
    expect(seasonNote("2027-01-05")).toMatch(/New Year/);
  });
  it("asks for human posts, not news, and never invents her life", () => {
    const prompt = buildStarterIdeasPrompt("2026-12-28", 3, ["Looker tile filters"]);
    expect(prompt).toMatch(/not news/);
    expect(prompt).toMatch(/Never invent events, people or achievements/);
    expect(prompt).toContain("Looker tile filters");
  });
  it("writes a starter idea as her reflection with a question for a real detail", () => {
    const prompt = buildLinkedInPrompt({ idea: "Fresh starts", inputType: "starter", tone: "auto", recentTitles: [] });
    expect(prompt).toMatch(/personal, human post, not news/);
    expect(prompt).toMatch(/Never invent specific events/);
  });
});
