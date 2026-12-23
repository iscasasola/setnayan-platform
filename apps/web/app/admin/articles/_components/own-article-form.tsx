'use client';

/**
 * ✍ WRITE AN ARTICLE / EDIT ARTICLE (owner 8 Dec 2026): one full screen for both, Setnayan's own articles only.
 * Closing it keeps what was typed until the page is left; a save that did not land keeps every word on screen.
 */
import { useState } from 'react';
import { Check, PencilLine, Plus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { DateRow } from '@/app/_components/form-row-date';
import { TimeRow } from '@/app/_components/form-row-time';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { CHAPTER_BODY_MAX } from '@/lib/creator-chapters';
import { OWN_TIME, OWN_TITLE_MAX, type OwnArticleForm } from '@/lib/articles-own';
import { manilaDayKey } from '@/lib/manila-clock';
import type { DeskAct } from '@/lib/articles-desk-acts';
import { Problem, useDeskPress } from './desk-acts';

const BLANK: OwnArticleForm = { title: '', words: '', space: '', tags: '', day: '', time: OWN_TIME };

export function OwnArticleButton({
  act,
  spaces,
  edit = null,
  next,
  compact = false,
}: {
  act: DeskAct;
  spaces: readonly { key: string; name: string }[];
  /** The article as it was opened; null writes a new one. */
  edit?: { publicId: string; seen: string; public: boolean; form: OwnArticleForm } | null;
  next?: string;
  /** The phone's round ＋. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<OwnArticleForm>(edit?.form ?? BLANK);
  const [newId, setNewId] = useState('');
  const { busy, problem, press } = useDeskPress(act, next ?? null);
  const set = (k: keyof OwnArticleForm) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    return undefined;
  };
  const save = () =>
    press({ intent: 'save_article', ...form, ...(edit ? { id: edit.publicId, seen: edit.seen } : { new_id: newId }) }, () => {
      setOpen(false);
      if (!edit) setForm(BLANK);
    });
  const start = () => {
    // One id for one new article, however often Save is pressed.
    if (!edit && (newId === '' || form === BLANK)) setNewId(crypto.randomUUID());
    setOpen(true);
  };
  return (
    <>
      {edit ? (
        <ActionButton tone="brand" main icon={PencilLine} label="Edit" onClick={start} data-own-article="edit" />
      ) : compact ? (
        <button type="button" aria-label="Write an article" onClick={start} className="sn-press grid h-11 w-11 place-items-center rounded-full text-ink" data-own-article="new">
          <Plus aria-hidden className="h-5 w-5" />
        </button>
      ) : (
        <ActionButton tone="brand" main icon={PencilLine} label="Write an article" onClick={start} data-own-article="new" />
      )}
      {open ? (
        <RiseScreen
          kind="stack"
          data="own-article"
          title={edit ? 'Edit article' : 'Write an article'}
          line={edit ? (edit.public ? 'By Setnayan. Readers will see “Updated”.' : 'By Setnayan · to come') : 'By Setnayan'}
          busy={busy}
          onClose={() => setOpen(false)}
          thumb={
            <div className="space-y-2">
              {problem ? <Problem words={problem} again={save} /> : null}
              <ActionButton tone="brand" main icon={Check} label={edit ? 'Save changes' : form.day ? 'Save for that day' : 'Show it now'} busy={busy ? 'Saving…' : null} onClick={save} className="w-full" data-own-article-save="" />
            </div>
          }
        >
          <div className="mx-auto w-full max-w-2xl px-4 pb-6">
            <FormRows data="own-article">
              <TypedRow name="Title" value={form.title} boxed required maxLength={OWN_TITLE_MAX} onType={set('title')} onKeep={set('title')} data="own-title" />
              <TypedRow
                name="Words"
                value={form.words}
                long
                boxed
                required
                maxLength={CHAPTER_BODY_MAX}
                onType={set('words')}
                onKeep={set('words')}
                note="Leave an empty line to start a new paragraph. Start a line with • for a list. A setnayan.com link becomes a card."
                data="own-words"
              />
              <ChosenRow name="Space" value={form.space || null} options={spaces.map((s) => ({ key: s.key, label: s.name }))} onPick={set('space')} buttonText={form.space ? undefined : 'Choose a space'} data="own-space" />
              <TypedRow name="Tags · up to 3" value={form.tags} boxed maxLength={100} placeholder="venues, Tagaytay" onType={set('tags')} onKeep={set('tags')} data="own-tags" />
              {edit?.public ? null : (
                <>
                  <DateRow
                    name="Shows on"
                    value={form.day || null}
                    empty="Now"
                    today={manilaDayKey()}
                    min={manilaDayKey()}
                    onKeep={set('day')}
                    data="own-day"
                    note="Manila time. Nobody can read it before then."
                    below={form.day ? <ActionButton tone="neutral" quiet icon={X} label="Clear the date" onClick={() => set('day')('')} /> : null}
                  />
                  {form.day ? <TimeRow name="At" value={form.time} onKeep={set('time')} data="own-time" /> : null}
                </>
              )}
            </FormRows>
          </div>
        </RiseScreen>
      ) : null}
    </>
  );
}
