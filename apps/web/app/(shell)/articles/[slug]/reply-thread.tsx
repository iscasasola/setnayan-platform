'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, CircleCheck } from 'lucide-react';
import type { ArticleReply } from '@/lib/articles.server';
import { MAX_DEPTH } from '@/lib/article-thread';
import { formatCount } from '@/lib/format-number';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { ReportPageButton } from '@/app/_components/report-page-button';
import { articleWhen, ArticleParagraph, BylineName, initialsOf, ProofMark } from '../_components/article-bits';
import { SaveToEvent, type SaveEvent } from '../_components/save-to-event';
import { articleHref } from '@/lib/journal-move';
import { HeldNote } from '../_components/held-note';
import { HelpfulButton } from '../_components/helpful-button';
import { ReplyBox } from '../_components/reply-box';
import { AnswerButton } from '../_components/answer-button';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * 🧵 THE REPLY THREAD (Articles like Reddit · Stage 2; drawing 5 Dec 2026, screens 04–05).
 *
 * Replies under replies, three levels on screen (`MAX_DEPTH`): an answer deeper than that sits on the third level,
 * under the reply it answers. The line beside a reply folds its thread ("Anonymous 2 · 4 replies hidden") and
 * unfolds it. Each reply: Helpful, Reply (opens the box right under it), Report. The post writer's own replies wear
 * "Writer". A reply Setnayan took down stays only as a marker when answers sit under it, so the thread reads.
 *
 * Stage 5 (screens 27 · 30 · 31): the post's writer marks one reply "This answered it" — it rides to the top with a
 * check. A shop's one reply under the comment that named it is pinned first under that comment, in a tinted box
 * "Reply from …"; the shop itself sees "Reply as …" under such a comment until it has replied.
 *
 * The order comes from the server (`threadOrder` in lib/article-thread.ts, Best or New); this only draws it.
 */
type Writer = { signedIn: boolean; shopName: string | null; postingName: string | null };

export function ReplyThread({
  chapterId,
  replies,
  writer,
  loginHref,
  answerable = false,
  save,
}: {
  chapterId: string;
  replies: ArticleReply[];
  writer: Writer;
  loginHref: string;
  /** The viewer wrote the post: they may mark one reply "This answered it". */
  answerable?: boolean;
  /** Stage 5b "Save to my event": the viewer's events and the post; absent = no Save. */
  save?: { events: SaveEvent[] | null; slug: string; postTitle: string };
}) {
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  const [answering, setAnswering] = useState<string | null>(null);
  // ✏️ The reply being edited (owner 6 Dec 2026: a reply's words can be edited for its first 5 minutes). The server
  // gives the writer's own replies `editableUntil`; `now` moves on when the soonest of those ends, so Edit goes away
  // at the minute the database starts refusing it.
  const [editing, setEditing] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const ends = replies.map((r) => (r.editableUntil ? Date.parse(r.editableUntil) : NaN)).filter((t) => t > now);
    if (!ends.length) return;
    const t = window.setTimeout(() => setNow(Date.now()), Math.min(...ends) - now + 50);
    return () => window.clearTimeout(t);
  }, [replies, now]);
  const editable = (r: ArticleReply) => r.editableUntil !== null && Date.parse(r.editableUntil) > now;
  // 🔭 The app-wide reveal (reveal-on-open.ts): a thread a person unfolds, or a reply box they open, glides into view
  // when it runs past the bottom. `opened` is the row just opened; it goes back to null once the reveal has run, so
  // the next open is a new closed → open change.
  const [opened, setOpened] = useState<string | null>(null);
  const intend = useRevealOnOpen(opened !== null, () => ({ head: opened ? document.getElementById(`reply-${opened}`) : null }));
  useEffect(() => {
    if (opened !== null) setOpened(null);
  }, [opened]);
  // The server's reading order, regrouped under each reply (a reply whose parent is not served answers the post).
  const { roots, kids } = useMemo(() => {
    const ids = new Set(replies.map((r) => r.replyId));
    const kids = new Map<string, ArticleReply[]>();
    const roots: ArticleReply[] = [];
    for (const r of replies) {
      if (r.parentReplyId && ids.has(r.parentReplyId)) kids.set(r.parentReplyId, [...(kids.get(r.parentReplyId) ?? []), r]);
      else roots.push(r);
    }
    return { roots, kids };
  }, [replies]);

  const toggle = (id: string) => {
    if (folded.has(id)) {
      intend();
      setOpened(id);
    }
    setFolded((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const answer = (id: string) => {
    if (answering !== id) {
      intend();
      setOpened(id);
    }
    setAnswering(answering === id ? null : id);
  };

  // A render function, not a component: a component declared here would be a new type on every render, and every
  // row (its vote, an open reply box) would start over each time a thread is folded.
  // Helpful · Reply · Report (· This answered it, for the post's writer) under a shown reply.
  function acts(r: ArticleReply, pinned = false) {
    return (
      <div className="-ml-3 mt-0.5 flex flex-wrap items-center gap-1 text-sn-md text-ink/75">
        <HelpfulButton target={{ replyId: r.replyId }} count={r.helpful} voted={r.votedByMe} signedIn={writer.signedIn} loginHref={loginHref} />
        {writer.signedIn ? (
          <button
            type="button"
            onClick={() => answer(r.replyId)}
            aria-expanded={answering === r.replyId}
            className="inline-flex min-h-11 items-center rounded-full px-3 font-medium hover:bg-ink/[0.06] hover:text-ink"
          >
            Reply
          </button>
        ) : (
          <a href={loginHref} className="inline-flex min-h-11 items-center rounded-full px-3 font-medium hover:text-ink">
            Reply
          </a>
        )}
        {editable(r) ? (
          <button
            type="button"
            onClick={() => {
              setAnswering(null);
              setEditing(r.replyId);
            }}
            className="inline-flex min-h-11 items-center rounded-full px-3 font-medium hover:bg-ink/[0.06] hover:text-ink"
          >
            Edit
          </button>
        ) : null}
        {save ? (
          <SaveToEvent events={save.events} href={`${articleHref(save.slug)}#reply-${r.replyId}`} text={r.body} postTitle={save.postTitle} />
        ) : null}
        {r.mine ? null : (
          <ReportPageButton
            targetType="chapter_reply"
            targetId={r.replyId}
            label="Report"
            triggerClassName="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sn-md font-medium text-ink/75 hover:bg-ink/[0.06] hover:text-ink"
          />
        )}
        {answerable && !r.mine && !pinned ? <AnswerButton chapterId={chapterId} replyId={r.replyId} marked={r.answer} /> : null}
      </div>
    );
  }

  // The words of a shown reply, or, while its writer edits them, the same box holding them.
  function words(r: ArticleReply, pinned = false) {
    return editing === r.replyId ? (
      <div className="mt-1 pb-1">
        <ReplyBox
          chapterId={chapterId}
          signedIn={writer.signedIn}
          shopName={writer.shopName}
          postingName={writer.postingName}
          loginHref={loginHref}
          editing={{ replyId: r.replyId, body: r.body }}
          onSent={() => setEditing(null)}
          onCancel={() => setEditing(null)}
        />
      </div>
    ) : (
      <>
        <div className="mt-0.5">
          <ArticleParagraph text={r.body} />
        </div>
        {acts(r, pinned)}
      </>
    );
  }

  function box(r: ArticleReply) {
    return answering === r.replyId ? (
      <div className="mt-1 pb-1">
        <ReplyBox
          chapterId={chapterId}
          signedIn={writer.signedIn}
          shopName={writer.shopName}
          postingName={writer.postingName}
          loginHref={loginHref}
          parentReplyId={r.replyId}
          answering={r.byline.name}
          onSent={() => setAnswering(null)}
        />
      </div>
    ) : null;
  }

  function reply(r: ArticleReply, depth: number) {
    const under = kids.get(r.replyId) ?? [];
    if (r.rightOfReply && !folded.has(r.replyId)) {
      // A shop's one reply to the comment that named it: pinned first under it, tinted, "Reply from …" (screen 30).
      return (
        <li key={r.replyId} id={`reply-${r.replyId}`} className="pt-3" data-right-of-reply>
          <div className="rounded-2xl bg-ink/[0.04] p-3">
            <p className="flex flex-wrap items-center gap-1 text-sn-md text-ink/70">
              <span>Reply from</span>
              <BylineName byline={r.byline} />
              <span aria-hidden>·</span>
              <span>{articleWhen(r.createdAt)}</span>
            </p>
            {r.held ? (
              <div className="mt-1 space-y-1">
                <HeldNote table="creator_chapter_replies" id={r.replyId} postingName={writer.postingName} />
                <ArticleParagraph text={r.body} />
              </div>
            ) : (
              words(r, true)
            )}
            {box(r)}
          </div>
          {under.length ? <ul>{under.map((k) => reply(k, Math.min(depth + 1, MAX_DEPTH)))}</ul> : null}
        </li>
      );
    }
    const who = r.takenDown ? 'Taken down' : r.byline.name;
    if (folded.has(r.replyId)) {
      return (
        <li key={r.replyId} id={`reply-${r.replyId}`} className="pt-3">
          <button
            type="button"
            onClick={() => toggle(r.replyId)}
            aria-expanded={false}
            className="flex min-h-11 w-full items-center gap-2 text-sn-md text-ink/70 hover:text-ink"
          >
            <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            <span>
              {who} · {r.answers ? `${formatCount(r.answers + 1)} replies hidden` : 'hidden'}
            </span>
          </button>
        </li>
      );
    }
    return (
      <li key={r.replyId} id={`reply-${r.replyId}`} className="flex gap-2.5 pt-3" data-reply-depth={depth}>
        <div className="flex w-8 shrink-0 flex-col items-center">
          <span
            aria-hidden
            className={`flex h-8 w-8 items-center justify-center rounded-full text-sn-sm font-semibold ${
              r.anonymous || r.takenDown ? 'bg-ink/[0.08] text-ink/75' : 'bg-ink text-cream'
            }`}
          >
            {r.takenDown ? '–' : r.anonymous ? `A${r.byline.name.replace(/\D+/g, '')}` : initialsOf(r.byline.name)}
          </span>
          <button
            type="button"
            onClick={() => toggle(r.replyId)}
            aria-expanded
            aria-label={`Fold ${who}’s thread`}
            className="group mt-0.5 flex min-h-4 w-11 flex-1 justify-center"
          >
            <i aria-hidden className="block w-px bg-ink/15 group-hover:w-0.5 group-hover:bg-ink/40" />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1 text-sn-md text-ink/70">
            {r.takenDown ? (
              <span>Taken down by Setnayan</span>
            ) : (
              <BylineName byline={r.byline} you={r.mine && r.anonymous} />
            )}
            {r.writer ? (
              <span className="rounded bg-terracotta/10 px-1.5 text-sn-xs font-semibold text-terracotta-700">Writer</span>
            ) : null}
            {r.proof ? <ProofMark text={r.proof} /> : null}
            <span aria-hidden>·</span>
            <span>{articleWhen(r.createdAt)}</span>
            {r.answer ? <TheAnswer /> : null}
          </p>
          {r.takenDown ? (
            <p className="mt-0.5 text-sn-base italic text-ink/60">It broke the house rules.</p>
          ) : r.held ? (
            <div className="mt-1 space-y-1">
              <HeldNote table="creator_chapter_replies" id={r.replyId} postingName={writer.postingName} />
              <ArticleParagraph text={r.body} />
            </div>
          ) : (
            <>
              {words(r)}
              {r.namesYourShop && writer.shopName && answering !== r.replyId ? (
                <button type="button" onClick={() => answer(r.replyId)} className={actionButtonClass('neutral', { extra: 'my-1.5' })}>
                  Reply as {writer.shopName}
                </button>
              ) : null}
            </>
          )}
          {box(r)}
          {under.length ? (
            // Inside the reply's own column, so its fold folds them too. From the third level on the answers no longer
            // pull back toward the line (the drawing's `.kids`), so a long chain stays readable at 375 px.
            <ul className={depth < MAX_DEPTH ? '-ml-1.5' : undefined}>{under.map((k) => reply(k, Math.min(depth + 1, MAX_DEPTH)))}</ul>
          ) : null}
        </div>
      </li>
    );
  }

  return (
    <ul className="mt-1">
      {roots.map((r) => reply(r, 0))}
    </ul>
  );
}

/** ✓ "This answered it" on the reply the post's writer marked (screen 27). */
function TheAnswer() {
  return (
    <span className="inline-flex basis-full items-center gap-1 font-semibold text-success-700" data-the-answer>
      <CircleCheck aria-hidden className="h-4 w-4" strokeWidth={2} />
      This answered it
    </span>
  );
}
