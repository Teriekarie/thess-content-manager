import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/provider";
import { getBrandContext } from "@/lib/data";
import { addDays, DEFAULT_POSTING_DAYS, weekDates, weekStart, weekday } from "@/lib/dates";
import { draftFromIdea, overBudget, type IdeaRow } from "@/lib/drafting";
import { fetchStarterIdeas, fetchTrendingIdeas, type TrendingSuggestion } from "@/lib/trending";

/** The posting days of a week, from today on, that have no post yet. */
export function freePostingDays(
  weekOf: string,
  today: string,
  takenDates: readonly string[],
  postingDays: readonly number[] = DEFAULT_POSTING_DAYS,
): string[] {
  const taken = new Set(takenDates);
  return weekDates(weekOf).filter(
    (d) => d >= today && postingDays.includes(weekday(d)) && !taken.has(d),
  );
}

/**
 * Your own ideas first (oldest first), then saved personal suggestions, then saved news
 * suggestions, of which at most `maxNews` are used. Dates and holidays are left out.
 */
export function orderIdeas<T extends { input_type: string; created_at: string }>(
  ideas: readonly T[],
  maxNews = 1,
): T[] {
  const usable = ideas.filter((i) => i.input_type !== "event");
  const byAge = (a: T, b: T) => a.created_at.localeCompare(b.created_at);
  return [
    ...usable.filter((i) => i.input_type !== "trending" && i.input_type !== "starter").sort(byAge),
    ...usable.filter((i) => i.input_type === "starter").sort(byAge),
    ...usable.filter((i) => i.input_type === "trending").sort(byAge).slice(0, maxNews),
  ];
}

/** How many of the days still to fill should be a news topic: one at most, never the only post. */
export function newsSlots(daysToFill: number, newsAlreadyUsed: number): number {
  return daysToFill >= 2 && newsAlreadyUsed === 0 ? 1 : 0;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Picks `count` items so the week covers different pillars: first ones whose pillar is
 * neither already used this week nor already picked, then whatever is left if that is not enough.
 */
export function pickVaried<T extends { pillar: string }>(
  items: readonly T[],
  count: number,
  usedPillars: readonly string[],
): T[] {
  const picked: T[] = [];
  const taken = [...usedPillars];
  for (const item of items) {
    if (picked.length >= count) break;
    if (item.pillar && !taken.some((p) => same(p, item.pillar))) {
      picked.push(item);
      taken.push(item.pillar);
    }
  }
  for (const item of items) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked;
}

/**
 * Moves AI-centred items after the rest, keeping at most `max` of them up front,
 * so a week is not all about AI when other topics are available.
 */
export function limitAi<T extends { aboutAi: boolean }>(items: readonly T[], max = 1): T[] {
  const ai = items.filter((i) => i.aboutAi);
  const other = items.filter((i) => !i.aboutAi);
  return [...ai.slice(0, max), ...other, ...ai.slice(max)];
}

export type PlanResult = {
  week: string;
  status: "done" | "partial" | "full" | "nothing";
  made: number;
  failed: number;
  fromOwnIdeas: number;
  fromTrending: number;
  note: string;
};

/**
 * Makes sure a week has a post on every free posting day.
 * Uses saved ideas first, then fills what is left from what is trending on the web.
 * Running it again only fills days that are still free, so it never makes duplicates.
 */
export async function planWeek(
  supabase: SupabaseClient,
  profileId: string,
  options: { week: string; today: string; source: "button" | "schedule" },
): Promise<PlanResult> {
  const { today } = options;

  async function look(weekOf: string) {
    const { data } = await supabase
      .from("posts")
      .select("scheduled_for, status, title, pillar")
      .eq("profile_id", profileId)
      .eq("platform", "linkedin")
      .gte("scheduled_for", weekOf)
      .lte("scheduled_for", addDays(weekOf, 6));
    const kept = (data ?? []).filter((p) => p.status !== "discarded");
    return {
      titles: kept.map((p) => p.title as string),
      pillars: [...new Set(kept.map((p) => (p.pillar as string) ?? "").filter(Boolean))],
      free: freePostingDays(weekOf, today, kept.map((p) => p.scheduled_for as string)),
    };
  }

  let week = weekStart(options.week);
  let { titles, pillars: usedPillars, free } = await look(week);
  // When this week's posting days have passed or are full, plan next week instead.
  if (free.length === 0 && week === weekStart(today)) {
    week = addDays(week, 7);
    ({ titles, pillars: usedPillars, free } = await look(week));
  }
  const base = { week, made: 0, failed: 0, fromOwnIdeas: 0, fromTrending: 0 };
  if (free.length === 0) return { ...base, status: "full", note: "" };

  const { data: saved } = await supabase
    .from("ideas")
    .select("id, raw_content, input_type, tone, created_at")
    .eq("profile_id", profileId)
    .eq("status", "new")
    .limit(100);
  const chosen = orderIdeas(saved ?? [], 1).slice(0, free.length) as (IdeaRow & { created_at: string })[];
  const fromOwnIdeas = chosen.filter((i) => i.input_type !== "trending" && i.input_type !== "starter").length;
  let fromTrending = chosen.filter((i) => i.input_type === "trending").length;

  // Not enough saved ideas: look at what is trending and use that for the empty days.
  const brand = await getBrandContext(supabase, profileId);
  let note = "";
  const preferred = new Map<string, string>();
  const missing = free.length - chosen.length;
  if (missing > 0) {
    if (await overBudget(supabase, profileId)) {
      note = "Your monthly AI budget is used up, so trending topics were not searched.";
    } else {
      try {
        const { data: recent } = await supabase
          .from("posts")
          .select("title")
          .eq("profile_id", profileId)
          .eq("platform", "linkedin")
          .neq("status", "discarded")
          .order("created_at", { ascending: false })
          .limit(12);
        const recentTitles = (recent ?? []).map((r) => r.title as string);
        // Mostly personal and seasonal posts, with at most one news topic, so the page
        // does not read like a news feed.
        const news = newsSlots(missing, fromTrending);
        const picks: TrendingSuggestion[] = [];
        if (news > 0) {
          try {
            const found = await fetchTrendingIdeas(supabase, profileId, brand, usedPillars, recentTitles);
            picks.push(...pickVaried(limitAi(found, 1), news, usedPillars));
          } catch {
            // No news this week is fine: personal posts fill the day instead.
          }
        }
        const starters = await fetchStarterIdeas(supabase, profileId, brand, missing - picks.length, recentTitles);
        picks.push(
          ...pickVaried(limitAi(starters, 0), missing - picks.length, [...usedPillars, ...picks.map((p) => p.pillar)]),
        );
        for (const suggestion of picks) {
          const { data: added } = await supabase
            .from("ideas")
            .insert(suggestion.row)
            .select("id, raw_content, input_type, tone, created_at")
            .single();
          if (!added) continue;
          chosen.push(added as IdeaRow & { created_at: string });
          preferred.set(added.id, suggestion.pillar);
          if (added.input_type === "trending") fromTrending += 1;
        }
        if (picks.length < missing) note = "Not enough suitable topics were found to fill every day.";
      } catch (error) {
        note =
          error instanceof AiError && error.code === "not-configured"
            ? "The AI is not connected."
            : "The topic suggestions did not work this time.";
      }
    }
  }
  if (chosen.length === 0) return { ...base, status: "nothing", note };

  const results = await Promise.all(
    chosen.map((idea, i) =>
      draftFromIdea(supabase, profileId, idea, brand, {
        scheduledFor: free[i],
        recentTitles: titles,
        research: { status: "skipped", checked_on: null, notes: "", sources: [] },
        // Each draft is told which pillars the rest of the week covers, so it can take a different one.
        pillarHint: {
          prefer: preferred.get(idea.id) ?? null,
          avoid: [
            ...usedPillars,
            ...chosen.filter((other) => other.id !== idea.id).map((other) => preferred.get(other.id) ?? ""),
          ].filter(Boolean),
        },
      }),
    ),
  );
  const made = results.filter((r) => r.ok).length;
  const failed = results.length - made;
  return {
    week,
    made,
    failed,
    fromOwnIdeas,
    fromTrending,
    status: made === free.length ? "done" : made > 0 ? "partial" : "nothing",
    note: failed > 0 && !note ? `${failed} draft${failed === 1 ? "" : "s"} could not be written.` : note,
  };
}

/** Saves a record of a plan run so the board can show when it last ran and what it did. */
export async function recordPlanRun(
  supabase: SupabaseClient,
  profileId: string,
  source: "button" | "schedule",
  startedAt: Date,
  result: PlanResult | null,
  error = "",
) {
  await supabase.from("scheduled_jobs").insert({
    profile_id: profileId,
    job_type: source === "schedule" ? "weekly_plan_auto" : "weekly_plan_manual",
    scheduled_for: result?.week ?? weekStart(new Date().toISOString().slice(0, 10)),
    status: !result
      ? "failed"
      : result.status === "done"
        ? "done"
        : result.status === "partial"
          ? "partial"
          : "skipped",
    started_at: startedAt.toISOString(),
    completed_at: new Date().toISOString(),
    error_summary: (error || result?.note || "").slice(0, 300),
    metadata: result ?? {},
  });
}
