'use client';

import { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { StayConfirmForm, StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { deleteChapter, updateChapter } from '@/app/dashboard/(account)/creator/actions';
import { CHAPTER_BODY_MAX } from '@/lib/creator-chapters';

/**
 * ✏️🗑 YOUR OWN POST, ON THE POST (supplier walk 4, 23 Dec 2026). Under the owner's 3 posts a day, real shops post for the
 * first time; a typo or a wrong price could only be fixed on "Your Chapters", a page no Articles screen or supplier screen
 * opens. Edit (title and words) and Delete now sit on the post, for its writer alone, through the same two shipped actions
 * (`updateChapter` / `deleteChapter`, `surface=articles`). The words may be edited at any time, as "Your Chapters"
 * always allowed; the 5-minute rule is for comments and replies (owner, 6 Dec 2026).
 */
export function OwnPost({ chapterId, title, body, hasReplies }: { chapterId: string; title: string; body: string; hasReplies: boolean }) {
  const [editing, setEditing] = useState(false);
  const intend = useRevealOnOpen(editing, () => ({ head: document.querySelector('[data-own-post-edit]') }));
  const keep = () => undefined;

  if (editing) {
    return (
      <StayForm door="accCreator.updateChapter" action={updateChapter} resetOnSaved={false} onSaved={() => setEditing(false)} className="mt-3 space-y-3 border-t border-ink/10 pt-2" data-own-post-edit>
        <input type="hidden" name="surface" value="articles" />
        <input type="hidden" name="chapter_id" value={chapterId} />
        <FormRows width="wide" data="edit-a-post">
          <TypedRow name="Title" value={title} fieldName="title" boxed required maxLength={160} onKeep={keep} />
          <TypedRow name="Your post" value={body} fieldName="body" long boxed required maxLength={CHAPTER_BODY_MAX} onKeep={keep} />
        </FormRows>
        <div className="flex flex-wrap gap-2">
          <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Saving…">
            <Check aria-hidden className="h-4 w-4" strokeWidth={2} />
            Save
          </SubmitButton>
          <ActionButton tone="neutral" quiet icon={X} label="Cancel" type="button" onClick={() => setEditing(false)} />
        </div>
      </StayForm>
    );
  }
  return (
    <div className="-ml-3 mt-1 flex flex-wrap items-center gap-1" data-own-post>
      <ActionButton
        tone="neutral"
        quiet
        icon={Pencil}
        label="Edit"
        type="button"
        onClick={() => {
          intend();
          setEditing(true);
        }}
      />
      <StayConfirmForm
        door="accCreator.deleteChapter"
        action={deleteChapter}
        title="Delete this post?"
        message={hasReplies ? 'It leaves Articles for everyone, with its replies. This can’t be undone.' : 'It leaves Articles for everyone. This can’t be undone.'}
        confirmLabel="Delete"
      >
        <input type="hidden" name="surface" value="articles" />
        <input type="hidden" name="chapter_id" value={chapterId} />
        <SubmitButton className={actionButtonClass('danger', { quiet: true })} pendingLabel="Deleting…">
          <Trash2 aria-hidden className="h-4 w-4" strokeWidth={2} />
          Delete
        </SubmitButton>
      </StayConfirmForm>
    </div>
  );
}
