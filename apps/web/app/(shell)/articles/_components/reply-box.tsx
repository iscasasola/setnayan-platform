'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUp, Check, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePostingName } from '@/lib/article-links';
import { articleRefusal, type ArticleRefusal } from '@/lib/article-refusals';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { PostingAs } from './posting-as';

/**
 * Write a reply (drawing v15 "An article" · Replies; Stage 1 of Articles like Reddit, 5 Dec 2026).
 *
 * 🔑 NO NEW SERVER ACTION AND NO NEW ROUTE. The reply is inserted through the visitor's own session into
 * `creator_chapter_replies`, whose RLS admits a signed-in author on an open article and whose triggers decide the
 * rest: the shop the author speaks for, the anonymous choice (refused for a shop), the hold on an anonymous reply
 * that names a supplier, and the owner's rate limit. The browser chooses none of it. After a post the page is read
 * again, so the reply appears with its "Anonymous N" number from the server; a refusal is said on screen and the
 * words stay in the box.
 *
 * Posting as Anonymous is the default (drawing: "Anonymous, by default"). A shop always replies as the shop. A
 * person who picks their posting name and has none yet chooses it here, once.
 *
 * Stage 2 (threads): the same box answers a reply — `parentReplyId` — opened under that reply by its Reply. The
 * database decides whether that reply still takes answers (`article_reply_takes_answers`). The send button sits
 * inside the box, as the drawing's composer does.
 *
 * ✏️ EDIT (owner 6 Dec 2026: "you can edit your comment on the first 5 minutes"). With `editing`, the same box holds
 * the reply's words and saves an update of `body` through the writer's own session. The database refuses an edit after
 * the first 5 minutes (`articles_edit_window_closed`) and re-checks the hold, as for a new reply. Who the reply is
 * posted as cannot change here.
 */
export function ReplyBox({
  chapterId,
  signedIn,
  shopName,
  postingName,
  loginHref,
  parentReplyId = null,
  answering = null,
  onSent,
  editing = null,
  onCancel,
}: {
  chapterId: string;
  signedIn: boolean;
  shopName: string | null;
  postingName: string | null;
  loginHref: string;
  /** The reply this one answers; null answers the post. */
  parentReplyId?: string | null;
  /** The name shown in the box: "Reply to Anonymous 2". */
  answering?: string | null;
  /** Closes an inline box once its reply is in. */
  onSent?: () => void;
  /** Edit this reply's words instead of writing a new one. */
  editing?: { replyId: string; body: string } | null;
  /** Closes an edit without saving. */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState(editing?.body ?? '');
  const [name, setName] = useState('');
  const [anonymous, setAnonymous] = useState(!shopName);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<ArticleRefusal | null>(null);
  const [pending, start] = useTransition();
  const [myName, setMyName] = useState(postingName);

  if (!signedIn) {
    return (
      <p className="text-sn-base text-ink/75">
        <Link href={loginHref} className="font-semibold text-link underline underline-offset-2">
          Sign in to reply
        </Link>
      </p>
    );
  }

  const needsName = !shopName && !anonymous && !myName;
  const placeholder = editing ? 'Edit your words' : answering ? `Reply to ${answering}` : 'Write a reply';

  function submit() {
    const text = body.trim();
    setRefused(null);
    if (!text) return setError('Write something first.');
    let chosen: string | null = null;
    if (needsName) {
      chosen = normalizePostingName(name);
      if (!chosen) return setError('Pick a name of 3–30 letters, numbers, dots or underscores.');
    }
    setError(null);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return setError('Your session ended. Sign in again to reply.');
      if (editing) {
        const { data: saved, error: editError } = await supabase
          .from('creator_chapter_replies')
          .update({ body: text })
          .eq('reply_id', editing.replyId)
          .select('reply_id, held_at');
        if (editError || !saved || saved.length === 0) {
          const named = articleRefusal(editError?.message);
          return named ? setRefused(named) : setError('That didn’t save. Try again.');
        }
        onSent?.();
        toast.success(saved[0]?.held_at ? 'Saved. It waits for a quick review.' : 'Saved');
        // one-render: keep (client-write) — the edit was an update in the browser; re-read so the thread shows the new words.
        router.refresh();
        return;
      }
      if (chosen) {
        const { error: nameError } = await supabase.from('users').update({ posting_name: chosen }).eq('user_id', uid);
        if (nameError) {
          return setError(/duplicate|unique/i.test(nameError.message) ? 'That name is taken. Try another.' : 'We couldn’t save your name. Try again.');
        }
        setMyName(chosen);
      }
      const { data, error: insertError } = await supabase
        .from('creator_chapter_replies')
        .insert({
          chapter_id: chapterId,
          user_id: uid,
          body: text,
          posted_anonymously: !shopName && anonymous,
          parent_reply_id: parentReplyId,
        })
        .select('reply_id, held_at')
        .single();
      if (insertError || !data) {
        const named = articleRefusal(insertError?.message);
        return named ? setRefused(named) : setError('That didn’t post. Try again.');
      }
      setBody('');
      onSent?.();
      if (data.held_at) toast.info('Sent for a quick review');
      // one-render: keep (client-write) — the reply was an insert in the browser; re-read so it joins the thread with its Anonymous number.
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      {editing ? null : <PostingAs shopName={shopName} postingName={myName} anonymous={anonymous} onChange={setAnonymous} />}
      {needsName ? (
        <FormRows width="wide" data="reply-post-as">
          <TypedRow
            name="Your posting name"
            value={name}
            boxed
            maxLength={30}
            autoComplete="nickname"
            onType={setName}
            onKeep={(t) => {
              setName(t);
            }}
          />
        </FormRows>
      ) : null}
      {refused ? (
        <p role="alert" className="sn-tile p-3 text-sn-base text-ink/75" data-refused>
          <span className="font-semibold text-ink">{refused.lead}</span> {refused.rest}
        </p>
      ) : null}
      <div className="flex items-end gap-1 rounded-2xl border border-ink/15 bg-raised py-1 pl-4 pr-1 focus-within:border-ink/40"> {/* no-card-ok: the reply composer — a text field with its Send inside, not a frame */}
        <label className="min-w-0 flex-1">
          <span className="sr-only">{placeholder}</span>
          <textarea // field-ok: a reply composer — the chat composer's template (type, send), not a form row
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={body.includes('\n') || body.length > 60 ? 4 : 1}
            maxLength={5000}
            placeholder={placeholder}
            autoFocus={Boolean(parentReplyId || editing)}
            className="block max-h-40 min-h-10 w-full resize-none bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink/50"
          />
        </label>
        <ActionButton
          tone="brand"
          filled
          iconOnly
          icon={editing ? Check : ArrowUp}
          label={editing ? 'Save' : 'Send'}
          type="button"
          onClick={submit}
          busy={pending ? (editing ? 'Saving…' : 'Posting…') : undefined}
        />
      </div>
      {editing && onCancel ? (
        <ActionButton tone="neutral" quiet icon={X} label="Cancel" type="button" onClick={onCancel} />
      ) : null}
      {error ? (
        <p role="alert" className="text-sn-base text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
