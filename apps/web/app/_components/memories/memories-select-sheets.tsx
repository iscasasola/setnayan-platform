'use client';

/**
 * memories-select-sheets.tsx — ✋ THE THREE SHEETS LONG-PRESS SELECT OPENS on the event Memories grid (owner 3 Dec 2026,
 * "Approve all" on `prototypes/long_press_select_2026-12-03/`). Each is the ONE `Sheet` (half height on a phone, a
 * popup on a desktop) and each press reaches the SHIPPED server action, which checks every photo again:
 *
 *   · TAG (managers only, answer 7) — the shipped guest list, opened for all the picked photos that can be tagged.
 *     "On these photos" lists everyone on at least one, with "on 3 of 6", Remove (off every picked photo they are on)
 *     and Add to all (onto the rest). "Add someone": tick several guests, ONE Add button. A face-match guess says so; a
 *     guest who said "Not me" on a photo is never added to THAT photo, and the row says so before the press.
 *     → `memoriesPhotoTags` (`op` read · add · remove, `photos`, `guestIds`).
 *   · CHAPTER — the chapters this viewer may add to; one press puts every picked photo that may go there in it (the
 *     database decides each one). An "Everybody" chapter says first that more people will see them.
 *     → `memoriesPhotoTags` (`op: 'chapter'`, `photos`).
 *   · DELETE — asks ONCE, with the real count and the ones that stay (answer 4). Continue shows "Deleting…".
 */
import { useEffect, useId, useState, useTransition, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, FolderPlus, Plus, Trash2, X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { SheetGroup, SheetGroups } from '@/app/_components/sheet-groups';
import { ActionButton } from '@/components/action-button';
import { memoriesPhotoTags } from '@/app/dashboard/[eventId]/memories/photo-tag-actions';
import { bulkAddCandidates, type BulkTagAnswer, type BulkTagState } from '@/lib/memories-photo-tags';
import type { PhotoRef } from '@/lib/memories-select';
import type { MemoriesChapter } from '@/lib/memories-chapters';
import { chapterRefusalWords } from '@/lib/memories-chapters';
import { leftOutWords } from '@/lib/let-in-first';
import { countWords } from '@/lib/photo-select';
import { formatCount } from '@/lib/format-number';

/** Into <body>, like every sheet the gallery opens (the event layout's `<main>` captures `position: fixed`). */
function OnBody({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  return host ? createPortal(children, host) : null;
}

const photosWord = (n: number) => `${formatCount(n)} ${n === 1 ? 'photo' : 'photos'}`;

/** What a many-photo op did, as one toast line — counted, never pretended. */
export function bulkTagWords(verb: string, a: BulkTagAnswer): { text: string; bad: boolean } {
  const parts = [`${verb} ${formatCount(a.done)}`];
  if (a.notMe) parts.push(`${formatCount(a.notMe)} left off — they said “Not me”`);
  if (a.skipped) parts.push(`${formatCount(a.skipped)} skipped`);
  if (a.failed) parts.push(`${formatCount(a.failed)} couldn’t be saved`);
  if (a.leftOut?.length) parts.push(leftOutWords(a.leftOut));
  return { text: parts.join(' · '), bad: a.failed > 0 && a.done === 0 };
}

export function BulkTagSheet({
  eventId,
  photos,
  skipped,
  onClose,
  onSaid,
  fixture = null,
}: {
  eventId: string;
  /** /dev lab only — who is tagged, on fixture names (the lab has no database to read). */
  fixture?: BulkTagState | null;
  /** The picked photos that can be tagged (Papic shots). */
  photos: PhotoRef[];
  /** "2 skipped: 1 Event Hub file, 1 from Lumière Studio can’t be tagged." — null when every picked photo can be. */
  skipped: string | null;
  onClose: () => void;
  /** The toast after a write. */
  onSaid: (text: string, bad: boolean) => void;
}) {
  const heading = useId();
  const [state, setState] = useState<BulkTagState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [q, setQ] = useState('');
  const [pending, start] = useTransition();
  const first = photos[0];

  const run = (op: 'read' | 'add' | 'remove', guests: string[], verb: string) => {
    if (!first) return;
    setError(null);
    start(async () => {
      const r = await memoriesPhotoTags(eventId, {
        op,
        table: first.table,
        photoId: first.photoId,
        photos,
        ...(op === 'add' ? { guestIds: guests } : op === 'remove' ? { guestId: guests[0] } : {}),
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      }).catch(() => ({ ok: false as const, error: op === 'read' ? 'We couldn’t load who is tagged just now.' : 'We couldn’t reach Setnayan — nothing changed.' }));
      if (!r.ok) return setError(r.error);
      if (!('bulk' in r)) return;
      if (r.bulk.state) setState(r.bulk.state);
      else if (op === 'read') setError('We couldn’t load who is tagged just now.');
      if (op !== 'read') {
        const w = bulkTagWords(verb, r.bulk);
        onSaid(w.text, w.bad);
        if (op === 'add') setTicked(new Set());
      }
    });
  };
  useEffect(() => {
    if (fixture) return setState(fixture);
    run('read', [], '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, []);

  const n = state?.photos ?? photos.length;
  const candidates = state ? bulkAddCandidates(state, q, 30) : [];
  const pick = [...ticked];
  return (
    <OnBody>
      <Sheet open onClose={onClose} labelledById={heading} title={`Tag ${photosWord(photos.length)}`}>
        {/* 🪟 Two groups, told apart by space — no letter-spaced capitals (owner 8 Dec 2026, simpler pop-ups). */}
        <SheetGroups className="px-4 pb-4" attrs={{ 'data-select-tag-sheet': '' }}>
          <h2 id={heading} className="sr-only">
            Tag {photosWord(photos.length)}
          </h2>
          {skipped ? (
            <p className="pt-1 text-sn-md text-ink/65" data-select-skipped="">
              {skipped}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="pt-2 text-sn-base text-danger-700" data-select-error="">
              {error}
            </p>
          ) : null}
          {!state ? (
            <p className="py-3 text-sn-base text-ink/65">{error ? '' : 'Loading who is tagged…'}</p>
          ) : (
            <>
              <SheetGroup name="On these photos" first />
              {state.people.length === 0 ? <p className="pb-2 text-sn-base text-ink/65">No one is tagged on these yet.</p> : null}
              <ul className="divide-y divide-ink/10">
                {state.people.map((p) => (
                  <li key={p.guestId} className="flex min-h-12 items-center gap-2 py-1" data-select-tagged={p.guestId}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sn-lg text-ink">
                        {p.name}
                        {p.auto ? <span className="text-sn-sm text-ink/60"> · face match</span> : null}
                      </span>
                      <small className="block text-sn-sm text-ink/60">on {countWords(p.on, n)}</small>
                    </span>
                    {p.on < n ? (
                      <ActionButton tone="neutral" icon={Plus} label="Add to all" disabled={pending} onClick={() => run('add', [p.guestId], 'Added to')} data-select-add-all={p.guestId} />
                    ) : null}
                    <ActionButton tone="neutral" icon={X} label="Remove" disabled={pending} onClick={() => run('remove', [p.guestId], 'Removed from')} data-select-untag={p.guestId} />
                  </li>
                ))}
              </ul>
              <SheetGroup name="Add someone" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search your guests"
                aria-label="Search your guests"
                className="input-field my-1 w-full"
                data-select-tag-search=""
              />
              <ul className="divide-y divide-ink/10 pb-2">
                {candidates.map((g) => {
                  const on = ticked.has(g.guestId);
                  return (
                    <li key={g.guestId}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => setTicked((t) => {
                          const next = new Set(t);
                          if (next.has(g.guestId)) next.delete(g.guestId);
                          else next.add(g.guestId);
                          return next;
                        })}
                        className="flex min-h-12 w-full items-center gap-3 py-1 text-left"
                        data-select-tick-guest={g.guestId}
                      >
                        <span aria-hidden className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-sm border-[1.5px] ${on ? 'border-sn-accent bg-sn-accent text-sn-on-accent' : 'border-ink/50'}`}>
                          {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sn-lg text-ink">{g.name}</span>
                          {g.notMe ? (
                            <small className="block text-sn-sm text-ink/60">
                              Said “Not me” on {formatCount(g.notMe)}, so they would go on {formatCount(n - g.notMe)}
                            </small>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {q.trim() && candidates.length === 0 ? <li className="py-2 text-sn-base text-ink/65">No guest matches “{q.trim()}”.</li> : null}
              </ul>
              {!state.complete ? <p className="pb-2 text-sn-sm text-ink/60">We couldn’t read your whole guest list — some names may be missing.</p> : null}
              <div className="flex pt-2">
                <ActionButton
                  tone="brand"
                  main
                  icon={Plus}
                  label={pending && pick.length ? 'Adding…' : `Add ${formatCount(pick.length)} ${pick.length === 1 ? 'guest' : 'guests'} to ${photosWord(n)}`}
                  disabled={pending || pick.length === 0}
                  onClick={() => run('add', pick, 'Added to')}
                  className="flex-1"
                  data-select-tag-add=""
                />
              </div>
            </>
          )}
        </SheetGroups>
      </Sheet>
    </OnBody>
  );
}

export function BulkChapterSheet({
  eventId,
  photos,
  chapters,
  skipped,
  onClose,
  onSaid,
}: {
  eventId: string;
  /** The picked photos this viewer may put in a chapter. */
  photos: PhotoRef[];
  /** The chapters as the server answered for this viewer. */
  chapters: readonly MemoriesChapter[];
  skipped: string | null;
  onClose: () => void;
  onSaid: (text: string, bad: boolean) => void;
}) {
  const heading = useId();
  const targets = chapters.filter((c) => c.mayAdd);
  const [pick, setPick] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = photos[0];
  const chosen = targets.find((c) => c.id === pick) ?? null;

  const save = () => {
    if (!first || !chosen) return;
    setError(null);
    start(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const r = await memoriesPhotoTags(eventId, { op: 'chapter', table: first.table, photoId: first.photoId, photos, blockId: chosen.id, on: true }).catch(() => ({
        ok: false as const,
        error: 'We couldn’t reach Setnayan — nothing changed.',
      }));
      if (!r.ok) return setError(r.error || chapterRefusalWords(null));
      if (!('bulk' in r)) return;
      const a = r.bulk;
      const parts = [`${formatCount(a.done)} added to ${chosen.label}`];
      if (a.skipped) parts.push(`${formatCount(a.skipped)} can’t go there`);
      if (a.failed) parts.push(`${formatCount(a.failed)} couldn’t be saved`);
      onSaid(parts.join(' · '), a.done === 0);
      if (a.done > 0) onClose();
    });
  };

  return (
    <OnBody>
      <Sheet open onClose={onClose} labelledById={heading} title={`Add ${photosWord(photos.length)} to a chapter`}>
        <div className="px-4 pb-4" data-select-chapter-sheet="">
          <h2 id={heading} className="sr-only">
            Add {photosWord(photos.length)} to a chapter
          </h2>
          {skipped ? <p className="pt-1 text-sn-md text-ink/65">{skipped}</p> : null}
          {error ? (
            <p role="alert" className="pt-2 text-sn-base text-danger-700">
              {error}
            </p>
          ) : null}
          <ul className="divide-y divide-ink/10 pt-2">
            {targets.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={pick === c.id}
                  onClick={() => setPick(c.id)}
                  className="flex min-h-12 w-full items-center gap-3 py-1 text-left"
                  data-select-chapter={c.id}
                >
                  <FolderPlus aria-hidden className="h-5 w-5 flex-none text-ink/60" strokeWidth={1.9} />
                  <span className="min-w-0 flex-1 truncate text-sn-lg text-ink">{c.label}</span>
                  {pick === c.id ? <Check aria-hidden className="h-5 w-5 flex-none text-sn-accent" strokeWidth={2.4} /> : null}
                </button>
              </li>
            ))}
          </ul>
          {chosen?.who === 'everybody' ? (
            <p className="pt-2 text-sn-base text-ink/75" data-select-chapter-wider="">
              More people will see these. Everyone in {chosen.label} can open them.
            </p>
          ) : null}
          <div className="flex pt-3">
            <ActionButton
              tone="brand"
              main
              icon={FolderPlus}
              label={pending ? 'Saving…' : chosen ? `Add ${photosWord(photos.length)} to ${chosen.label}` : 'Pick a chapter'}
              disabled={pending || !chosen}
              onClick={save}
              className="flex-1"
              data-select-chapter-save=""
            />
          </div>
        </div>
      </Sheet>
    </OnBody>
  );
}

/** Delete asks ONCE: the real count, every copy goes, and which stay and why. */
export function BulkDeleteSheet({
  count,
  stays,
  title = (n: number) => `Delete ${photosWord(n)} forever?`,
  line = (n: number) => `Every copy of ${n === 1 ? 'this photo' : `these ${formatCount(n)} photos`} goes. This cannot be undone.`,
  confirm = 'Continue',
  pending,
  onContinue,
  onKeep,
}: {
  count: number;
  /**
   * "2 stay: 1 Event Hub file, 1 from Lumière Studio." — null (or none) when every picked photo goes. A list draws one
   * line each (the Portfolio's "1 is in the … files. It stays." · "2 are from your event albums. …").
   */
  stays: string | readonly string[] | null;
  title?: (n: number) => string;
  line?: (n: number) => string;
  /** The red button's word — the only press that deletes. */
  confirm?: string;
  pending: boolean;
  onContinue: () => void;
  onKeep: () => void;
}) {
  const heading = useId();
  return (
    <OnBody>
      <Sheet open onClose={pending ? () => {} : onKeep} labelledById={heading} title={title(count)}>
        <div className="px-4 pb-4" data-select-delete-confirm="">
          <h2 id={heading} className="sr-only">
            {title(count)}
          </h2>
          <p className="pt-1 text-sn-base text-ink/80">{line(count)}</p>
          {typeof stays === 'string' ? (
            <p className="pt-1.5 text-sn-md text-ink/60" data-select-stays="">
              {stays}
            </p>
          ) : stays && stays.length > 0 ? (
            <ul className="grid list-disc gap-1 pl-4 pt-1.5 text-sn-md text-ink/60" data-select-stays="">
              {stays.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2 pt-4">
            <ActionButton tone="danger" main icon={Trash2} label={pending ? 'Deleting…' : confirm} disabled={pending} onClick={onContinue} className="flex-1" data-select-delete-continue="" />
            <ActionButton tone="neutral" icon={X} label="Keep them" disabled={pending} onClick={onKeep} className="flex-1" />
          </div>
        </div>
      </Sheet>
    </OnBody>
  );
}
