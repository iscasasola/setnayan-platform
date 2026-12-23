'use client';

/**
 * ⏳ THE POST LIMIT'S ONE EDITOR (owner 8 Dec 2026; it lived on Setup › Business before). Opened from Rules, and from the
 * "Posting is paused" note that stands on every desk view while the limit is not set.
 */
import { useId, useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { POST_WINDOWS, postLimitProblem, postLimitWords, windowName } from '@/lib/articles-post-limit';
import type { DeskAct } from '@/lib/articles-desk-acts';
import { Problem, useDeskPress } from './desk-acts';

export function PostLimitButton({ act, posts, minutes, look }: { act: DeskAct; posts: number | null; minutes: number | null; look: 'row' | 'set' }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(posts === null ? '' : String(posts));
  const [every, setEvery] = useState(String(minutes ?? 1440));
  const [asked, setAsked] = useState(false);
  const titleId = useId();
  const { busy, problem, press } = useDeskPress(act, null);
  const wrong = postLimitProblem(typed);
  const go = () => {
    if (wrong) return setAsked(true);
    press({ intent: 'save_limit', posts: typed, minutes: every }, () => setOpen(false));
  };
  const start = () => {
    setTyped(posts === null ? '' : String(posts));
    setEvery(String(minutes ?? 1440));
    setAsked(false);
    setOpen(true);
  };
  // A window saved before this list existed keeps its own row, so opening the sheet never changes it.
  const windows = POST_WINDOWS.some((w) => String(w.minutes) === every) ? POST_WINDOWS : [...POST_WINDOWS, { minutes: Number(every), label: windowName(Number(every)) }];
  return (
    <>
      {look === 'set' ? (
        <ActionButton tone="brand" main icon={Clock} label="Set the post limit" onClick={start} data-post-limit-open="" />
      ) : (
        <ActionButton tone="neutral" icon={Clock} label={postLimitWords(posts, minutes) ?? 'Not set'} name="Change the post limit" onClick={start} data-post-limit-open="" />
      )}
      <Sheet open={open} onClose={() => (busy ? undefined : setOpen(false))} labelledById={titleId}>
        <div className="flex flex-col gap-4 p-5" data-post-limit="">
          <h2 id={titleId} className="pr-12 text-sn-xl font-semibold text-ink">
            Post limit
          </h2>
          <FormRows data="post-limit">
            <TypedRow
              name="Posts one account may publish"
              value={typed}
              onType={setTyped}
              onKeep={(t) => {
                setTyped(t);
                return undefined;
              }}
              check={postLimitProblem}
              inputMode="numeric"
              maxLength={5}
              data="post-limit-posts"
            />
            <ChosenRow name="In every" value={every} options={windows.map((w) => ({ key: String(w.minutes), label: w.label }))} onPick={setEvery} data="post-limit-every" />
          </FormRows>
          <p className="text-sn-base text-ink/70">Setnayan’s own articles are never limited. Leave the number empty to pause posting.</p>
          {asked && wrong ? (
            <p role="alert" className="text-sn-base font-semibold text-danger-700">
              {wrong}
            </p>
          ) : null}
          {problem ? <Problem words={problem} again={go} /> : null}
          <div className="grid grid-cols-2 gap-2">
            <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setOpen(false)} disabled={busy} className="w-full" />
            <ActionButton tone="brand" main icon={Check} label="Save limit" busy={busy ? 'Saving…' : null} onClick={go} className="w-full" data-post-limit-save="" />
          </div>
        </div>
      </Sheet>
    </>
  );
}
