'use client';

import { useMemo, useState } from 'react';
import { findPostLinks, normalizePostingName, normalizeTags } from '@/lib/article-links';
import { CHAPTER_BODY_MAX, PUBLIC_POSTS_ARE_FINDABLE } from '@/lib/creator-chapters';
import { ChosenRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import type { ArticleSpace } from '@/lib/articles.server';
import { createChapter } from '@/app/dashboard/(account)/creator/actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { StayForm } from '@/app/_components/stay-form';
import Link from 'next/link';
import { Plus, X } from 'lucide-react';
import { PostingAs } from './posting-as';
import { AlreadyAsked } from './already-asked';
import { AddMyEvent } from './add-my-event';
import type { EventLine } from '@/lib/article-event-line';
import { MY_ARTICLES_HREF } from '@/lib/journal-move';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * Write a post (drawing v15 "Write a post", approved 17 Nov · rises full screen). Text and links. No photos or
 * videos. It posts through the shipped `createChapter` (`surface=articles`) — no new server action.
 *
 *   · Posting as Anonymous ▾ (Stage 1, 5 Dec 2026: anonymous by default). A shop always posts as the shop.
 *   · Your posting name — only when the writer picks it and has none yet.
 *   · Space (Stage 3, Required) — one of Setnayan's eight; from inside a space it is already picked.
 *   · Title · Tags (up to 3) · Your post
 *   · Your links — each link the writer typed, as it will show: a setnayan.com link gets a card (read later from
 *     our own data); an outside link is "shown as text". Nothing is fetched while typing.
 *   · Add a poll (Stage 5, screen 33) — 2 to 4 choices and an optional question; it posts with the post, through
 *     the same action (a poll that will not save takes its post back with it).
 *   · ⓘ "Public posts can appear on Google and in AI answers."
 */
export function WriteSheet({
  shopName,
  postingName,
  spaces,
  space: pickedSpace = null,
  eventLine = null,
  proofMarks,
  wait = null,
  error,
}: {
  shopName: string | null;
  postingName: string | null;
  spaces: ArticleSpace[];
  space?: string | null;
  /** Stage 5b: the writer's own event, as "Add my event" offers it (null: none to offer, or a shop). */
  eventLine?: EventLine | null;
  /** Stage 5b: the writer's "Show my proof mark" switch (absent for a shop). */
  proofMarks?: boolean;
  /** The writer is at the posting limit: how many went out and when the next can (said in place of the form). */
  wait?: { lead: string; rest: string } | null;
  error: string | null;
}) {
  const [space, setSpace] = useState<string | null>(pickedSpace);
  const [body, setBody] = useState('');
  const [title, setTitle] = useState('');
  const spaceNames = useMemo(() => new Map(spaces.map((sp) => [sp.key, sp.name])), [spaces]);
  const [tagText, setTagText] = useState('');
  const links = useMemo(() => findPostLinks(body), [body]);
  const tags = normalizeTags(tagText);
  const [anonymous, setAnonymous] = useState(!shopName);
  const askName = !shopName && !anonymous && !postingName;
  const keep = () => undefined;
  const [pollOn, setPollOn] = useState(false);
  const [choices, setChoices] = useState<string[]>(['', '']);

  if (wait) {
    return (
      <div className="space-y-4" data-write-sheet>
        <div className="flex items-center gap-2">
          <CloseLink />
          <h1 className="flex-1 text-lg font-semibold text-ink">Write a post</h1>
        </div>
        <p role="status" className="sn-tile p-4 text-sn-base text-ink/75" data-posting-wait>
          <span className="font-semibold text-ink">{wait.lead}</span> {wait.rest}
        </p>
        <Link href={MY_ARTICLES_HREF} className={actionButtonClass('neutral')}>
          Your posts
        </Link>
      </div>
    );
  }

  return (
    <StayForm door="accCreator.createChapter" action={createChapter} className="space-y-4" refusalFirst data-write-sheet>
      <input type="hidden" name="surface" value="articles" />
      <input type="hidden" name="posted_anonymously" value={!shopName && anonymous ? '1' : '0'} />
      <input type="hidden" name="space_key" value={space ?? ''} />
      {pollOn ? <input type="hidden" name="poll" value="1" /> : null}
      {/* The sheet's head, as drawn: ✕ · the title · Post — Post sits where the thumb finishes, not under the form. */}
      <div className="flex items-center gap-2">
        <CloseLink />
        <h1 className="flex-1 text-lg font-semibold text-ink">Write a post</h1>
        <SubmitButton className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center" pendingLabel="Posting…">
          Post
        </SubmitButton>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      ) : null}
      <p className="text-sm text-ink/75">Text and links. No photos or videos.</p>

      <PostingAs shopName={shopName} postingName={postingName} anonymous={anonymous} onChange={setAnonymous} proofMarks={proofMarks} />

      <FormRows width="wide" data="write-a-post">
        {askName ? (
          <TypedRow
            name="Your posting name"
            value=""
            fieldName="posting_name"
            boxed
            required
            maxLength={30}
            autoComplete="nickname"
            check={(t) => (t.trim() && !normalizePostingName(t) ? '3–30 letters, numbers, dots or underscores' : null)}
            onKeep={keep}
          />
        ) : null}
        <ChosenRow
          name="Space"
          // The house's own "Required" under the name (form-row's RowName), gone once a space is picked.
          line={space ? null : <span className="text-sn-xs font-bold text-sn-accent">Required</span>}
          value={space}
          options={spaces.map((sp) => ({ key: sp.key, label: sp.name }))}
          onPick={setSpace}
          buttonText={space ? undefined : 'Choose a space'}
          data="write-space"
        />
        <TypedRow
          name="Title"
          value=""
          fieldName="title"
          boxed
          required
          maxLength={160}
          placeholder={shopName ? 'What to ask before you book a caterer' : 'Garden or church in Tagaytay for 150 guests?'}
          onType={setTitle}
          onKeep={(t) => setTitle(t)}
          below={<AlreadyAsked title={title} spaceNames={spaceNames} />}
        />
        <TypedRow
          name="Tags · up to 3"
          value=""
          fieldName="tags"
          boxed
          maxLength={100}
          placeholder="venues, Tagaytay"
          onType={setTagText}
          onKeep={(t) => {
            setTagText(t);
          }}
          below={
            tags.length > 0 ? (
              <span className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((t) => (
                  <span key={t} className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-sn-sm font-medium text-ink/80">
                    {t}
                  </span>
                ))}
              </span>
            ) : null
          }
        />
        <TypedRow
          name="Your post"
          value=""
          fieldName="body"
          long
          boxed
          required
          maxLength={CHAPTER_BODY_MAX}
          placeholder={shopName ? 'Share what you know, in your own words. Paste a link as it is.' : 'We’re torn between these two. Has anyone booked them? Paste a link as it is.'}
          onType={setBody}
          onKeep={(t) => {
            setBody(t);
          }}
        />
        {eventLine ? <AddMyEvent line={eventLine} /> : null}
        <SwitchRow
          name="Add a poll"
          line="2 to 4 choices. One vote per person."
          on={pollOn}
          onChange={setPollOn}
          data="write-poll"
          below={
            pollOn ? (
              <span className="block space-y-2 pt-2" data-poll-choices>
                <TypedRow
                  name="Question · optional"
                  value=""
                  fieldName="poll_question"
                  boxed
                  maxLength={140}
                  placeholder="Alin ang pipiliin ninyo?"
                  onKeep={keep}
                />
                {choices.map((c, i) => (
                  <TypedRow
                    key={i}
                    name={`Choice ${i + 1}`}
                    value={c}
                    fieldName="poll_choice"
                    boxed
                    required={i < 2}
                    maxLength={80}
                    onType={(t) => setChoices((was) => was.map((x, j) => (j === i ? t : x)))}
                    onKeep={(t) => setChoices((was) => was.map((x, j) => (j === i ? t : x)))}
                  />
                ))}
                {choices.length < 4 ? (
                  <button
                    type="button"
                    onClick={() => setChoices((was) => [...was, ''])}
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium text-link hover:underline"
                  >
                    <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
                    Add a choice
                  </button>
                ) : null}
              </span>
            ) : null
          }
        />
      </FormRows>

      {links.length > 0 ? (
        <div className="space-y-2" data-your-links>
          <p className="text-xs font-medium text-ink">Your links</p>
          {links.map((l) =>
            l.kind === 'setnayan' ? (
              <p key={l.text} className="sn-frame px-3 py-2 text-sm text-ink">
                <span className="block text-sn-sm text-ink/70">setnayan.com · shows as a card</span>
                {l.text}
              </p>
            ) : (
              <p key={l.text} className="px-1 text-sm">
                <span className="block break-all text-link underline decoration-ink/25 underline-offset-2">{l.text}</span>
                <span className="block text-sn-sm text-ink/70">Outside link · a link only, no card</span>
              </p>
            ),
          )}
          <p className="text-sn-sm text-ink/70">
            The card is read from Setnayan’s own data for that page. Nothing is fetched from outside sites.
          </p>
        </div>
      ) : null}

      <p className="text-sn-sm text-ink/70">{PUBLIC_POSTS_ARE_FINDABLE}</p>
    </StayForm>
  );
}

function CloseLink() {
  return (
    <Link href="/articles" aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-ink/[0.06]">
      <X aria-hidden className="h-5 w-5" strokeWidth={2} />
    </Link>
  );
}
