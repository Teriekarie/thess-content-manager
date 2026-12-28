import Link from "next/link";
import { Notice } from "@/components/notice";
import { OutcomeButtons } from "@/components/outcome-buttons";
import { btnDark, btnPrimary, btnSecondary, card, chip, platformChip, h1, h2 } from "@/components/ui";
import { requireOwner } from "@/lib/auth/session";
import { PLATFORMS, type Platform } from "@/lib/content/defaults";
import {
  addDays,
  formatDate,
  formatDay,
  isValidDate,
  lagosToday,
  weekDates,
  weekStart,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { setOutcome } from "../posts/actions";
import { generatePlan } from "./actions";

export const maxDuration = 300;

type Row = {
  id: string;
  platform: Platform;
  title: string;
  pillar: string;
  source_idea_id: string | null;
  format: string;
  length: string;
  visual_choice: string | null;
  status: string;
  scheduled_for: string | null;
  carried_over_count: number;
};

const VISUAL: Record<string, string> = {
  generate_image: "Designed graphic",
  carousel: "Carousel design",
  own_photo: "Your own photo",
  none: "No visual",
};
const ORDER: Platform[] = ["linkedin", "instagram_facebook", "x", "tiktok"];

function describePlan(plan: string | undefined): { kind: "ok" | "warn"; text: string } | null {
  if (!plan) return null;
  if (plan === "full") return { kind: "ok", text: "Every posting day in this week already has a post." };
  if (plan === "nothing" || plan === "no-ideas") {
    return {
      kind: "warn",
      text: "No drafts could be written this time. Add an idea in the Idea Inbox, or try again in a few minutes.",
    };
  }
  const match = plan.match(/^(\d+)-(\d+)(?:-(\d+))?$/);
  if (!match) return null;
  const made = Number(match[1]);
  const failed = Number(match[2]);
  const trending = Number(match[3] ?? 0);
  const drafts = `${made} draft${made === 1 ? "" : "s"} added to this week`;
  const source = trending > 0 ? `, ${trending} of them a news topic` : "";
  if (failed === 0) return { kind: "ok", text: `${drafts}${source}.` };
  return {
    kind: "warn",
    text: `${drafts}${source}. ${failed} could not be written, so the plan is partial. Press the button again to retry.`,
  };
}

export default async function WeekPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; error?: string; plan?: string; discarded?: string; posted?: string }>;
}) {
  const owner = await requireOwner();
  const { week, error, plan, discarded, posted } = await searchParams;
  const uuid = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);
  // A post just marked as posted or discarded has left the board; offer a one-time Undo.
  const justMoved = uuid(posted)
    ? { id: uuid(posted) as string, text: "Marked as posted and moved off your board. You can add its numbers in Analytics." }
    : uuid(discarded)
      ? { id: uuid(discarded) as string, text: "Post discarded and removed from your board." }
      : null;
  const today = lagosToday();
  const start = weekStart(week && isValidDate(week) ? week : today);
  const days = weekDates(start);
  const isThisWeek = start === weekStart(today);
  const back = isThisWeek ? "/week" : `/week?week=${start}`;

  const supabase = await createClient();
  const columns =
    "id, platform, title, pillar, format, length, visual_choice, status, scheduled_for, carried_over_count, source_idea_id";
  const [{ data: inWeek }, { data: undated }, { data: lastAuto }, { count: postedCount }] = await Promise.all([
    supabase
      .from("posts")
      .select(columns)
      .eq("profile_id", owner.id)
      .eq("status", "planned")
      .gte("scheduled_for", start)
      .lte("scheduled_for", days[6])
      .order("created_at"),
    supabase
      .from("posts")
      .select(columns)
      .eq("profile_id", owner.id)
      .is("scheduled_for", null)
      .eq("status", "planned")
      .order("created_at"),
    supabase
      .from("scheduled_jobs")
      .select("status, started_at, error_summary")
      .eq("profile_id", owner.id)
      .eq("job_type", "weekly_plan_auto")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("posts")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", owner.id)
      .eq("status", "posted")
      .gte("scheduled_for", start)
      .lte("scheduled_for", days[6]),
  ]);
  const posts = (inWeek ?? []) as Row[];
  // Where each post came from, for the Source link on trending and holiday posts.
  const ideaIds = [...new Set([...posts, ...((undated ?? []) as Row[])].map((p) => p.source_idea_id).filter(Boolean))];
  const { data: sourceRows } = ideaIds.length
    ? await supabase.from("ideas").select("id, source_url, source_title").in("id", ideaIds as string[])
    : { data: [] };
  const sources = new Map(
    (sourceRows ?? [])
      .filter((r) => typeof r.source_url === "string" && /^https?:\/\//.test(r.source_url))
      .map((r) => [r.id as string, { url: r.source_url as string, title: (r.source_title as string) || (r.source_url as string) }]),
  );
  const active = posts.filter((p) => p.status !== "discarded");
  const counts = ORDER.map((p) => `${PLATFORMS[p]} ${active.filter((x) => x.platform === p).length}`);

  const planMessage = describePlan(plan);
  const autoLine = lastAuto
    ? `Automatic plan last ran ${formatDate(String(lastAuto.started_at).slice(0, 10))}: ${
        lastAuto.status === "done"
          ? "week filled"
          : lastAuto.status === "partial"
            ? "partly filled"
            : lastAuto.status === "skipped"
              ? "nothing needed"
              : "it did not work"
      }${lastAuto.error_summary ? `. ${lastAuto.error_summary}` : "."}`
    : "The automatic plan runs every Sunday at 6:00 PM Lagos time. It has not run yet.";

  const Card = ({ post }: { post: Row }) => (
    <article className={`flex flex-wrap gap-4 rounded-xl border border-line bg-surface p-5 ${
      post.status === "discarded" ? "opacity-70" : ""
    }`}>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={platformChip(post.platform)}>{PLATFORMS[post.platform]}</span>
          {post.format ? <span className={chip}>{post.format}</span> : null}
          {post.platform === "linkedin" ? <span className={chip}>{post.length} form</span> : null}
          {post.visual_choice ? <span className={chip}>{VISUAL[post.visual_choice]}</span> : null}
          {post.carried_over_count > 0 ? (
            <span className="rounded-full bg-[#e4eafb] px-2.5 py-1 text-[13px] font-semibold text-[#23449f]">
              Carried over
            </span>
          ) : null}
        </div>
        <h3 className="text-[17px] font-semibold leading-snug">{post.title}</h3>
        {post.pillar ? <p className="text-sm text-muted">Pillar: {post.pillar}</p> : null}
        {post.source_idea_id && sources.has(post.source_idea_id) ? (
          <a href={sources.get(post.source_idea_id)!.url} target="_blank" rel="noopener noreferrer"
            className="truncate text-sm text-muted underline">
            Source: {sources.get(post.source_idea_id)!.title}
          </a>
        ) : null}
        <OutcomeButtons postId={post.id} status={post.status} scheduledFor={post.scheduled_for} back={back} today={today} />
      </div>
      <Link href={`/posts/${post.id}`} className={`${btnSecondary} self-start`}>Open</Link>
    </article>
  );

  return (
    <div className="flex max-w-[1240px] flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={h1}>{isThisWeek ? "This week" : "Week"}</h1>
          <p className="mt-1 text-muted">
            {formatDate(start)} to {formatDate(days[6])} · Still to post: {counts.join(" · ")}
          </p>
          {postedCount ? (
            <p className="mt-1 text-sm text-muted">
              {postedCount} posted this week ·{" "}
              <Link href="/analytics#posts" className="underline">see them in Analytics</Link>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/week?week=${addDays(start, -7)}`} className={btnSecondary}>Previous</Link>
          {!isThisWeek ? <Link href="/week" className={btnSecondary}>This week</Link> : null}
          <Link href={`/week?week=${addDays(start, 7)}`} className={btnSecondary}>Next</Link>
          <Link href="/inbox" className={btnPrimary}>Add an idea</Link>
        </div>
      </header>

      <section aria-label="Plan this week" className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex flex-[1_1_320px] flex-col gap-1 text-sm text-muted">
          <p>
            Gives Tuesday, Wednesday and Thursday a post each. Your saved ideas are used first. Empty
            days get personal and seasonal posts written for you, with at most one news topic a week.
            Days that already have a post are left alone. If this week&apos;s days have passed, next
            week is planned instead.
          </p>
          <p>{autoLine}</p>
        </div>
        <form action={generatePlan}>
          <input type="hidden" name="week" value={start} />
          <SubmitButton className={btnDark} pendingLabel="Writing the week… up to two minutes">
            Generate this week&apos;s plan
          </SubmitButton>
        </form>
      </section>

      {planMessage ? <Notice kind={planMessage.kind}>{planMessage.text}</Notice> : null}

      {justMoved ? (
        <form action={setOutcome} role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg bg-ok-soft px-4 py-2 text-sm text-ok">
          <input type="hidden" name="id" value={justMoved.id} />
          <input type="hidden" name="outcome" value="undo" />
          <input type="hidden" name="back" value={back} />
          <span>{justMoved.text}</span>
          <button type="submit" className="min-h-11 font-semibold underline">Undo</button>
        </form>
      ) : null}
      {error === "date" ? <Notice kind="warn">Please choose a valid date.</Notice> : null}

      {posts.length === 0 ? (
        <p className={`${card} text-muted`}>
          {postedCount
            ? "Everything planned for this week is posted. Well done."
            : "Nothing planned for this week yet. Press Generate this week's plan, or add an idea in the Idea Inbox."}
        </p>
      ) : null}

      {days.map((day) => {
        const dayPosts = posts
          .filter((p) => p.scheduled_for === day)
          .sort((a, b) => ORDER.indexOf(a.platform) - ORDER.indexOf(b.platform));
        if (!dayPosts.length) return null;
        return (
          <section key={day} aria-label={formatDay(day)} className="flex flex-col gap-3">
            <h2 className={h2}>
              {formatDay(day)} <span className="font-normal text-muted">{formatDate(day)}{day === today ? " · today" : ""}</span>
            </h2>
            {dayPosts.map((post) => <Card key={post.id} post={post} />)}
          </section>
        );
      })}

      {(undated ?? []).length ? (
        <section aria-label="No date yet" className="flex flex-col gap-3">
          <h2 className={h2}>No date yet</h2>
          {((undated ?? []) as Row[]).map((post) => <Card key={post.id} post={post} />)}
        </section>
      ) : null}

      <p className="text-sm text-muted">
        Nothing is posted for you. You copy each post to its platform yourself, then mark it here.
      </p>
    </div>
  );
}
