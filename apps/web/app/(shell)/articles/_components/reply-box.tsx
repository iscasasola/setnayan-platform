'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePostingName } from '@/lib/article-links';
import { SENT_FOR_REVIEW, writeRefusalFor, type WriteRefusal } from '@/lib/article-write-refusals';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { PostingAs } from './posting-as';
import { HeldNote } from './held-note';

/**
 * Write a reply (drawing v15 "An article" · Replies; Stage 1 of "Articles like Reddit", owner-approved 5 Dec 2026).
 * ONE level deep — there is nothing to reply TO but the article (the table has no parent column; Stage 2 adds it).
 *
 * 🔑 NO NEW SERVER ACTION AND NO NEW ROUTE. The reply is inserted through the visitor's own session into
 * `creator_chapter_replies`, whose RLS admits a signed-in author on an open article and whose triggers decide
 * everything the browser must not (20271378851984): the shop it speaks for (a shop is never anonymous), whether it is
 * held because it names a supplier, and the owner's rate limit. The new reply is appended in place; a refusal is
 * said on screen and the words stay in the box.
 *
 * 🕶 "Posting as Anonymous ▾" by default. Choosing the posting name with none set asks for one first.
 */
export type NewReply = {
  replyId: string;
  body: string;
  createdAt: string;
  name: string;
  asShop: boolean;
  held: boolean;
};

export function ReplyBox({
  chapterId,
  signedIn,
  shopName,
  postingName,
  loginHref,
  onPosted,
}: {
  chapterId: string;
  signedIn: boolean;
  shopName: string | null;
  postingName: string | null;
  loginHref: string;
  onPosted?: (r: NewReply) => void;
}) {
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [anonymous, setAnonymous] = useState(!shopName);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<WriteRefusal | null>(null);
  const [posted, setPosted] = useState<NewReply[]>([]);
  const [pending, start] = useTransition();
  const [myName, setMyName] = useState(postingName);
  const toast = useToast();

  if (!signedIn) {
    return (
      <p className="text-sn-base text-ink/75">
        <Link href={loginHref} className="font-semibold text-link underline underline-offset-2">
          Sign in to reply
        </Link>
        {' · '}Reading stays open to everyone.
      </p>
    );
  }

  const needsName = !shopName && !anonymous && !myName;

  function submit() {
    const text = body.trim();
    if (!text) return setError('Write something first.');
    let chosen: string | null = null;
    if (needsName) {
      chosen = normalizePostingName(name);
      if (!chosen) return setError('Pick a name of 3–30 letters, numbers, dots or underscores.');
    }
    setError(null);
    setRefusal(null);
    start(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return setError('Your session ended. Sign in again to reply.');
      if (chosen) {
        const { error: nameError } = await supabase.from('users').update({ posting_name: chosen }).eq('user_id', uid);
        if (nameError) {
          return setError(/duplicate|unique/i.test(nameError.message) ? 'That name is taken. Try another.' : 'We couldn’t save your name. Please try again.');
        }
        setMyName(chosen);
      }
      const { data, error: insertError } = await supabase
        .from('creator_chapter_replies')
        .insert({ chapter_id: chapterId, user_id: uid, body: text, is_anonymous: !shopName && anonymous })
        .select('reply_id, created_at, posted_as_vendor_id, is_anonymous, held_at')
        .single();
      // A refusal keeps the words: the box is cleared only after a reply that landed.
      if (insertError || !data) return setRefusal(writeRefusalFor(insertError?.message));
      const reply: NewReply = {
        replyId: data.reply_id as string,
        body: text,
        createdAt: data.created_at as string,
        name: data.posted_as_vendor_id ? (shopName ?? 'Your shop') : data.is_anonymous ? 'Anonymous' : (chosen ?? myName ?? 'You'),
        asShop: Boolean(data.posted_as_vendor_id),
        held: Boolean(data.held_at),
      };
      setPosted((p) => [...p, reply]);
      onPosted?.(reply);
      setBody('');
      if (reply.held) toast.info(SENT_FOR_REVIEW);
    });
  }

  return (
    <div className="space-y-3">
      {posted.map((r) => (
        <div key={r.replyId} className="space-y-2 rounded-xl bg-ink/[0.03] px-3 py-2" data-new-reply>
          <p className="text-sn-md text-ink/70">
            <span className="font-medium text-ink">{r.name}</span>
            {r.asShop ? <span className="ml-1 text-sn-xs font-semibold text-ink/80">Supplier</span> : null}
            <span className="ml-1 rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-sn-xs font-semibold text-ink/80">You</span> · now
          </p>
          {r.held ? <HeldNote table="creator_chapter_replies" id={r.replyId} postingName={myName} /> : null}
          <p className="whitespace-pre-line text-sn-base text-ink/90">{r.body}</p>
        </div>
      ))}
      <PostingAs shopName={shopName} postingName={myName} anonymous={anonymous} onChange={setAnonymous} />
      {needsName ? (
        <FormRows width="wide" data="reply-post-as">
          <TypedRow
            name="Your posting name"
            value={name}
            boxed
            maxLength={30}
            placeholder="tagaytaybride"
            autoComplete="nickname"
            onType={setName}
            onKeep={(t) => {
              setName(t);
            }}
            note="Your name on the posts and replies you sign. Your account stays behind it, so Report still works."
          />
        </FormRows>
      ) : null}
      {refusal ? (
        <p role="alert" className="rounded-xl bg-ink/[0.04] px-3 py-2 text-sn-base text-ink/75" data-refusal={refusal.kind}>
          <span className="font-semibold text-ink">{refusal.lead}</span> {refusal.rest}
        </p>
      ) : null}
      <label className="block">
        <span className="sr-only">Write a reply</span>
        <textarea // field-ok: a reply composer — the chat composer's template (type, send), not a form row
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Write a reply"
          className="input-field"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sn-base text-danger-700">
          {error}
        </p>
      ) : null}
      <ActionButton tone="brand" main icon={Send} label="Reply" type="button" onClick={submit} busy={pending ? 'Posting…' : null} />
    </div>
  );
}
