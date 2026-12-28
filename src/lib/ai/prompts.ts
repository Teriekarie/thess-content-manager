import { TONES, type Tone } from "@/lib/content/defaults";

export type BrandContext = {
  positioning: string;
  bio: string;
  audience: string[];
  pillars: string[];
  keywords: string[];
  bannedPhrases: string[];
  voiceGuide: string | null;
  /** Rules the author approved from her own feedback. */
  learnedRules?: string[];
};

const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- (none set)");

/** The stable part of every writing request: who the author is and how she writes. */
export function buildSystemPrompt(brand: BrandContext): string {
  return `You write social media content for one person, the author, who reviews and posts everything herself. You are her writing partner, not a marketing agency.

<author>
Positioning: ${brand.positioning || "(not set)"}
Bio: ${brand.bio || "(not set)"}
She writes for a global audience.
</author>

<audience>
${list(brand.audience)}
</audience>

<content_pillars>
${list(brand.pillars)}
</content_pillars>

<keyword_library>
${list(brand.keywords)}
</keyword_library>

<voice>
${brand.voiceGuide ?? "No voice guide has been approved yet. Write in clear, natural, everyday English: warm, thoughtful and direct; professional without sounding corporate; confident but not boastful; occasionally witty; comfortable admitting uncertainty."}
</voice>
${
  brand.learnedRules?.length
    ? `\n<learned_from_feedback note="Rules the author approved from her ratings and edits. Follow them.">\n${list(brand.learnedRules)}\n</learned_from_feedback>\n`
    : ""
}
<writing_rules>
- One central idea per post. Start with a specific opening, never clickbait.
- Short paragraphs with blank lines between them, easy to read on a phone.
- Sound like a knowledgeable person sharing a real thought. Humour, opinion and a point of view are welcome; the post does not have to be serious.
- Preserve the author's point of view. Do not invent a stronger opinion than she gave.
- Never invent anecdotes, project results, statistics, quotes, clients, employers or credentials. Use only what the author supplied. If a real detail would help and is missing, write the post without it and ask for it in clarifying_question.
- Do not claim expert-level skill in a tool just because it is mentioned.
- Every post stands on its own. Write about the subject of the idea and nothing else. Do not steer it back to AI, automation, data, dashboards or her job unless the idea itself is about them. A post about the season, a holiday, current events, a film, a personal moment or working life is just that, with no "what will you automate" angle and no tech twist.
- When a post is about AI, keep it about AI: do not also pull in automation or dashboards unless the idea mentions them.
- Do not mention Nigeria or any other country, city or nationality unless the idea is about that place. Greetings are global, never "from Nigeria".
- When the post is about her field, work 3-6 search keywords that fit its actual subject naturally into the opening and body. Never stuff keywords. Personal, seasonal and general posts need no search keywords. Make the topic clear in the first line.
- Hashtags only when relevant, never more than asked for, and never inside the body.
- At most one emoji, and only if it truly fits. Avoid repeated dashes, engagement bait ("Comment YES"), manufactured controversy and fake vulnerability.
- Use British spelling.
- Never use these phrases:
${list(brand.bannedPhrases)}
</writing_rules>

<quiet_safety_check>
The author does not share confidential material, so expect safety_status "clear". Only use "needs_review" if the draft would name a real employer, client, colleague, customer or internal project, or reveal a non-public figure. In that case rewrite it generically and say what you changed in review_notes. Use "blocked" only for credentials or personal data about other people.
</quiet_safety_check>`;
}

export function toneInstruction(tone: Tone): string {
  switch (tone) {
    case "funny":
      return "Tone: light and funny. Relatable, witty, human. The humour must come from the real observation, not from invented events.";
    case "opinion":
      return "Tone: the author's own opinion, stated plainly and kindly.";
    case "school_of_thought":
      return "Tone: a school of thought. Lay out a way of thinking about the subject and why it is useful.";
    case "serious":
      return "Tone: practical and serious. Clear, useful, grounded.";
    default:
      return `Tone: choose whichever of these suits the idea best: ${Object.values(TONES).slice(1).join(", ")}.`;
  }
}

export type IdeaType = "thought" | "learning_note" | "trending" | "event" | "starter";

const IDEA_KIND: Record<IdeaType, string> = {
  thought: "the author's rough thought",
  learning_note: "the author's learning note",
  trending: "the suggested topic",
  event: "the occasion",
  starter: "the post idea suggested for her",
};

export function buildLinkedInPrompt(input: {
  idea: string;
  inputType: IdeaType;
  tone: Tone;
  recentTitles: string[];
  research?: string | null;
  pillarHint?: { prefer?: string | null; avoid: string[] } | null;
  revision?: { currentPost: string; question?: string | null; answer: string } | null;
}): string {
  return `Write a LinkedIn post, in "linkedin", from ${IDEA_KIND[input.inputType]} below.

<idea>
${input.idea}
</idea>
${
  input.inputType === "trending"
    ? "\nThis topic was suggested from current news, so it is not the author's own words. Do not claim she has personal experience of it or put an opinion in her mouth. Write it as a clear, useful take that she can adjust, and use clarifying_question to ask for her own view.\n"
    : ""
}${
  input.inputType === "starter"
    ? "\nThis is a personal, human post, not news and not a tech update. Write it as her own reflection, observation or light moment about the subject, in first person, kept general enough to be true for her. Never invent specific events, people, places, numbers or achievements in her life. Do not bring in AI, automation, data or dashboards unless the idea is about them. Make it feel like a real person talking, and invite a genuine conversation. Use clarifying_question to ask for one personal detail that would make it truly hers.\n"
    : ""
}${
  input.inputType === "event"
    ? "\nThis post marks the occasion above on its date. Write about the occasion itself, warmly and for a global audience: a season's greeting, a reflection or a light, human moment. Do not bring in work, AI, automation, data or dashboards unless the occasion is about technology, and do not mention any country. Do not invent personal memories, traditions or plans for her. Keep it short. Use clarifying_question to ask for one personal detail she might add.\n"
    : ""
}${
  input.research
    ? `\n<current_context note="Found by a live web search today. Use it to keep the post current. Only state a fact from it if it is clearly reported there, and never invent details beyond it. Hashtags seen in use may inform your hashtag choice.">\n${input.research}\n</current_context>\n`
    : ""
}${toneInstruction(input.tone)}

Choose short or long form to suit the idea, and set "length" accordingly. Recommend the best format and explain why in one sentence. Give exactly two alternative opening lines that take a different angle from the main one. Pick the pillar from the author's list.

Then, in "instagram_facebook", adapt that same post into ONE caption that will be posted on both Instagram and Facebook. Keep the central message. Make it shorter, more visual and more conversational. Do not copy the LinkedIn text sentence for sentence. Recommend a format and, if an image or carousel would help, give the cover text.

Finally, in "x", write the same idea for X. ${X_GUIDE}
${input.recentTitles.length ? `\nRecent posts, to avoid repeating an angle:\n${list(input.recentTitles)}` : ""}${
    input.pillarHint?.prefer
      ? `\nWrite this one for the pillar "${input.pillarHint.prefer}", so the week covers different pillars.`
      : ""
  }${
    input.pillarHint?.avoid.length
      ? `\nOther posts this week already cover these pillars:\n${list(input.pillarHint.avoid)}\nIf the idea honestly fits a different pillar, take that angle so the week has variety. Never force a pillar the idea does not fit.`
      : ""
  }${input.revision ? `\n${revisionBlock(input.revision, "Apply the same changes to the Instagram and Facebook caption and the X post.")}` : ""}`;
}

const X_GUIDE =
  "One punchy post that makes sense on its own, in plain words, with the post and its hashtags together under 280 characters. Lead with the sharpest line, not a greeting. At most two hashtags, and none is fine. Only if the idea genuinely needs more room, add up to four follow-up posts in thread, each under 280 characters; otherwise leave thread empty. Do not copy the LinkedIn text sentence for sentence.";

export function buildXPrompt(linkedInBody: string): string {
  return `Adapt the LinkedIn post below for X.

<linkedin_post>
${linkedInBody}
</linkedin_post>

${X_GUIDE}`;
}

export function buildXRevisionPrompt(currentPost: string, instructions: string): string {
  return `This is a post for X. ${X_GUIDE}

${revisionBlock({ currentPost, answer: instructions })}`;
}

export function buildSocialPrompt(linkedInBody: string): string {
  return `Adapt the LinkedIn post below into ONE caption that will be posted on both Instagram and Facebook.

<linkedin_post>
${linkedInBody}
</linkedin_post>

Keep the central message. Make it shorter, more visual and more conversational. Do not copy the LinkedIn text sentence for sentence. Recommend a format and, if an image or carousel would help, give the cover text.`;
}

export function buildTikTokPrompt(linkedInBody: string): string {
  return `Turn the LinkedIn post below into a short TikTok video script the author records herself.

<linkedin_post>
${linkedInBody}
</linkedin_post>

Keep the central message. Give a strong spoken opening, the full spoken script, 3-5 beats, on-screen text, suggested shots or screen recordings, a caption and a realistic duration in seconds.`;
}

export function buildVoiceGuidePrompt(samples: string[], styleReferences: string[]): string {
  return `Write a voice guide for the author, based on her own writing samples below. The guide will be given to a writer so drafts sound like her.

<writing_samples>
${samples.map((s, i) => `<sample index="${i + 1}">\n${s}\n</sample>`).join("\n")}
</writing_samples>
${
  styleReferences.length
    ? `\n<style_references note="Other people's posts the author likes. Learn the style only. Never copy sentences.">\n${styleReferences
        .map((s, i) => `<reference index="${i + 1}">\n${s}\n</reference>`)
        .join("\n")}\n</style_references>\n`
    : ""
}
Describe what you actually observe: sentence length and rhythm, vocabulary, how she opens and closes, how she uses humour, how personal she gets, punctuation habits, and things she never does. Use short headed sections and concrete do and don't examples drawn from the samples. Keep it under 500 words. Do not invent traits the samples do not show.`;
}

export function buildResearchQuestion(idea: string, today: string): string {
  return `Today is ${today}. Search the web for what is recent (roughly the last 30 days) and relevant to the topic of this idea, written by a professional who works in AI, automation and data:

<idea>
${idea}
</idea>

Report in under 180 words:
- 2 to 4 short notes on recent developments, announcements or discussions, each with its date.
- Hashtags you saw in actual use for this topic on public pages (only ones you saw).
If nothing recent and relevant turns up, say so plainly. Do not pad. Do not present old news as new.`;
}

export const TRENDING_AREAS = [
  "AI models and AI at work (any company)",
  "Workflow automation, business processes and no-code or low-code tools",
  "Data analytics, dashboards and business intelligence",
  "Technology, AI, data and automation in oil and gas and the wider energy industry",
  "Careers, hiring and skills in tech",
  "Major technology and business news worldwide",
  "Tech and business news from Nigeria and Africa",
  "Funny or relatable moments of working life and office technology",
];

export function buildTrendingQuestion(today: string): string {
  return `Today is ${today}. Search the web for what people are discussing this week across ALL of these areas. Run separate searches for different areas:
${list(TRENDING_AREAS)}

List 7 to 9 items, with at least one from each area where something recent exists. No more than two items may be about the same company or product, and no more than three may have AI as their main subject: most weeks have plenty of news that is not about AI. For each give one plain sentence on what is being discussed and its date. Skip anything older than about two weeks.`;
}

export function buildTrendingIdeasPrompt(
  notes: string,
  sources: { title: string; url: string }[],
  avoidPillars: string[] = [],
  recentTitles: string[] = [],
): string {
  return `From the research notes below, suggest 4 or 5 post topics for the author.

<research_notes>
${notes}
</research_notes>

<sources>
${sources.map((s) => `- ${s.title}: ${s.url}`).join("\n")}
</sources>

Each suggestion needs a topic, an angle phrased as a question she could answer in her own words, a fitting tone (include at least one light or funny one when the notes allow), and the source_url copied exactly from the list above. Only suggest topics that appear in the notes.\n\n${
    recentTitles.length
      ? `Her recent posts, so you can avoid repeating their subjects:\n${list(recentTitles)}\n\n`
      : ""
  }Give each suggestion the content pillar it fits best, copied exactly from the author's list of pillars. Every suggestion must use a different pillar, so a week built from them is not all one subject.${
    avoidPillars.length
      ? ` These pillars are already covered this week, so choose others first: ${avoidPillars.join("; ")}.`
      : ""
  }

Make them as varied as the notes allow: each from a different subject area, a mix of worldwide and African stories, and never two suggestions about the same company, product or event.

At most one suggestion may have AI as its main subject. The rest must be about something else, such as data quality, a process or tool change, careers and skills, working life, the energy industry, or business news. Set about_ai honestly for each.`;
}

export function buildEventsQuestion(today: string, until: string): string {
  return `Today is ${today}. Search the web for notable dates between ${today} and ${until}. Run separate searches for these groups:
- International and United Nations days (for example days about technology, AI, data, privacy, cybersecurity, education, women, disability, human rights, volunteering, health).
- Widely marked global occasions and cultural moments (religious festivals, year-end and new-year moments, big shopping days such as Black Friday and Cyber Monday).
- Major technology conferences, product events and industry weeks.
- Nigerian public holidays and cultural occasions.

List as many as you find, aiming for 15 or more, each with its exact date and the page that confirms it. Only include dates you found confirmed on a page. Note when a date is still provisional (for example, dates set by moon sighting).`;
}

export function buildEventsPrompt(notes: string, sources: { title: string; url: string }[], today: string, until: string): string {
  return `From the research notes below, list the dates between ${today} and ${until} that are worth a post for the author.

<research_notes>
${notes}
</research_notes>

<sources>
${sources.map((s) => `- ${s.title}: ${s.url}`).join("\n")}
</sources>

Cast a wide net. Include: public holidays and global occasions she would naturally greet her audience on; international days she can tie to her work or her audience, even loosely (education, women in tech, privacy, human rights, volunteering); big cultural and shopping moments; and tech events. Give each one an honest angle about the occasion itself: for holidays and cultural moments, a warm global greeting or reflection with no work or tech twist and no country named; only technology days and tech events link to her field. Leave out only days that have nothing she could sensibly say about them. Mix worldwide and Nigerian dates. Use only dates stated in the notes, in YYYY-MM-DD form, and copy each source_url exactly from the list. Up to 20, one entry per occasion.`;
}

export function buildCarouselPrompt(postBody: string): string {
  return `Turn the post below into the text for a carousel of slides.

<post>
${postBody}
</post>

Give a cover headline, 4 to 6 content slides with one point each, and a closing slide. Keep every slide short enough to read at a glance. Use only what the post says. Do not add facts, numbers or examples that are not in it.`;
}

export type FeedbackItem = {
  rating: "up" | "down";
  comment: string;
  title: string;
  platform: string;
  excerpt: string;
};
export type EditItem = { before: string; after: string };

export function buildLearningPrompt(input: {
  feedback: FeedbackItem[];
  edits: EditItem[];
  instructions?: string[];
  activeRules: string[];
  dismissedRules: string[];
}): string {
  const fb = input.feedback
    .map(
      (f, i) =>
        `<feedback index="${i + 1}" rating="${f.rating === "up" ? "liked" : "not liked"}" platform="${f.platform}">\nTitle: ${f.title}\nHer note: ${f.comment || "(no note)"}\nOpening of the draft: ${f.excerpt}\n</feedback>`,
    )
    .join("\n");
  const ed = input.edits
    .map((e, i) => `<edit index="${i + 1}">\n<before>\n${e.before}\n</before>\n<after>\n${e.after}\n</after>\n</edit>`)
    .join("\n");
  return `The author rates drafts and sometimes edits them herself. Find what she consistently wants, so future drafts need less correcting.

<ratings_and_notes>
${fb || "(none)"}
</ratings_and_notes>

<her_own_edits>
${ed || "(none)"}
</her_own_edits>

<change_requests_she_made>
${list(input.instructions ?? [])}
</change_requests_she_made>

<rules_already_in_use>
${list(input.activeRules)}
</rules_already_in_use>

<rules_she_rejected>
${list(input.dismissedRules)}
</rules_she_rejected>

Suggest up to 5 short, practical writing rules (each under 20 words), for example "Keep the opening to one short line" or "Fewer hashtags, three at most".
- A note or change request she wrote that states a lasting preference ("too formal", "less hashtags") may become a rule by itself. One-off requests about a single post ("mention the theme") are not rules. For a lasting one, set evidence_count to 1 and type "direct_instruction".
- Any other rule needs the same pattern in at least two separate ratings or edits. Count them honestly in evidence_count.
- Liked drafts show what to keep doing; not liked drafts and edits show what to change.
- Ignore one-off changes that only make sense for one post (a fact, a name, a date).
- Do not repeat or reword a rule already in use or one she rejected.
- If nothing clear stands out, return an empty list. Do not invent preferences.`;
}

/**
 * The author's change request. It comes last and outranks the general style rules,
 * because a request like "less about work" must win over "work in the search keywords".
 */
export function revisionBlock(
  revision: { currentPost: string; question?: string | null; answer: string },
  extra = "",
): string {
  return `<current_draft>
${revision.currentPost}
</current_draft>
${revision.question ? `\nYou asked the author: ${revision.question}\n` : ""}
<author_instructions>
${revision.answer}
</author_instructions>

Rewrite the draft following the author's instructions above. They are the most important part of this request:
- If she asks to remove or tone down a topic, word, tone or idea, take it out properly, even where the general rules say otherwise. For example, if she says the post is not about work, leave out work talk and search keywords.
- If she asks to add something or gives a new detail, include it clearly.
- If she answers your question with a detail, use it.
- Change what she asked for and keep the rest. Where she asked for a change, the new version must clearly show it; do not hand back near-identical wording.
- Still never invent facts or personal stories, and never use the phrases on her never-use list.
${extra ? `- ${extra}\n` : ""}Set clarifying_question to null unless something essential is still missing.`;
}

export function buildSocialRevisionPrompt(currentPost: string, instructions: string): string {
  return `This is a caption posted on both Instagram and Facebook.

${revisionBlock({ currentPost, answer: instructions })}`;
}

export function buildTikTokRevisionPrompt(currentScript: string, instructions: string): string {
  return `This is a short TikTok video script the author records herself. Return the full updated script with its beats, on-screen text, shots, caption and duration.

${revisionBlock({ currentPost: currentScript, answer: instructions })}`;
}

/** What part of the year it is, so suggested posts can take a cue from the season. */
export function seasonNote(today: string): string {
  const [, m, d] = today.split("-").map(Number);
  if ((m === 12 && d >= 20) || (m === 1 && d <= 10)) {
    return "It is the year-end and New Year period: reflection on the year, rest, gratitude, fresh starts, resolutions, plans and hopes for the new year.";
  }
  if (m === 1) return "It is January: new routines, goals, getting back into the swing of work.";
  if (m === 12) return "It is December: the year winding down, festive season, wrapping things up.";
  if (m >= 3 && m <= 5) return "It is spring in much of the world: mid-year momentum and new projects.";
  if (m >= 6 && m <= 8) return "It is mid-year: halfway reviews, holidays, summer pace.";
  return "It is late in the year: busy final quarter, planning ahead.";
}

export function buildStarterIdeasPrompt(today: string, count: number, recentTitles: string[]): string {
  return `Today is ${today}. ${seasonNote(today)}

Suggest ${count} post ideas for the author that feel human and real, not news and not a tech broadcast. Mix these kinds, each idea a different kind:
- A seasonal post that takes its cue from the time of year above.
- A personal reflection or lesson: a habit, a mistake, a change of mind, a small win, how she works, what she is learning.
- An opinion about working life, careers or growing in her field.
- A light, relatable or funny observation about everyday work or life.
- A conversation starter that invites her audience to share their own experience.

Rules:
- At most one idea may touch AI, and none needs to. Do not add automation, data or dashboard angles to ideas that are not about them.
- Never invent events, people or achievements in her life. Phrase each idea so she can fill in her own story, and give the angle as a question she can answer.
- Give each idea the content pillar it fits best, copied exactly from her list, using a different pillar for each where possible.
${recentTitles.length ? `\nHer recent posts, so you avoid repeating their subjects:\n${list(recentTitles)}\n` : ""}`;
}
