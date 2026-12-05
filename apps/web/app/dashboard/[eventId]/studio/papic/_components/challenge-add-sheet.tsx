'use client';

import { challengeNeed, challengeTitle, displayChallengePrompt, needWords, type CaptureKind, type PapicMissionType } from '@/lib/papic-missions';
import { TileFace } from '@/app/papic/guest/_components/papic-challenge-panel';
import { PapicStayForm } from './papic-stay-form';
import { WriteChallengeForm } from './write-challenge-form';
/**
 * challenge-add-sheet.tsx — "+ ADD A CHALLENGE", A POP-UP IN THE PAPIC CARD (owner ruling 2026-10-24: "opens a POP-UP:
 * the shared bottom sheet, not a new page and not inline. A search box over title and prompt, a category PickMenu
 * dropdown, and a Photo/Clip filter. The list comes from the 631 library and hides the ones already on the event.
 * Tapping one adds it through the shipped action. '+ Add your own' lives in that sheet.").
 *
 * NOTHING HERE IS NEW MACHINERY:
 *   · the list is the SHIPPED picker read (`fetchPickerRows`, `lib/papic-challenge-picker.ts` — the same query, order,
 *     "taken" rule and page size the challenges page uses), run with the browser's own client on open and on every
 *     filter change, so Home's render carries none of the library;
 *   · a tap posts the SHIPPED `addLibraryChallengeAction` (library_id; the server's caps decide);
 *   · "Write a challenge" (the sheet's second state, `write-challenge-form.tsx`) posts the SHIPPED
 *     `createCoupleChallengeAction` — Title ≤ 30, Challenge ≤ 90, Needs Photo · 5s clip · 10s clip (approved 2026-12-05).
 * At the cap (10 running) the sheet still opens, says so, and turns nothing on — the server refuses an 11th anyway.
 *
 * 🎚 THE SLOT VARIANT (owner 2026-10-27: *"there will be 10 challenges the can make. choose a challenge or turn that
 * challenge off"*): in the Papic card each of the ten rows IS this sheet's trigger — the row's name (or "Choose a
 * challenge" where a slot has none yet). Opened from a row, the sheet CHOOSES that slot's challenge: both forms post
 * `replace_mission_id`, and the server puts the pick in the row's place and retires the old one — photos already taken
 * keep it. No "Add a challenge" button in the card any more; the same search and "Create your own" live here.
 */

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { PenLine, Plus } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { SubmitButton } from '@/app/_components/submit-button';
import { PickMenu } from '../../../website/editor/_components/pick-menu';
import { createClient } from '@/lib/supabase/client';
import { fetchPickerRows, sanitizeQuery, type PickerRow } from '@/lib/papic-challenge-picker';
import { CATEGORY_LABELS, CATEGORY_ORDER, type ChallengeCategory } from '@/lib/papic-challenge-categories';
import { formatCount } from '@/lib/format-number';
import { addLibraryChallengeAction } from '../actions';
import type { PapicCardSeat } from '@/lib/papic-home-href';

type Read = { rows: PickerRow[]; total: number } | 'loading' | 'unread';

export function ChallengeAddSheet({
  eventId,
  eventType,
  taken,
  full,
  returnTo,
  slot = null,
}: {
  eventId: string;
  eventType: string | null;
  /** The library rows this event already carries — hidden from the list (the shipped picker's own rule). */
  taken: readonly number[];
  /** 10 already running — nothing more may be turned on. */
  full: boolean;
  returnTo: PapicCardSeat | null;
  /**
   * 🎚 One of the card's ten rows: `mission` is the challenge in it now (null = a slot still to choose). The trigger is
   * the row's name; a pick replaces it in place.
   */
  slot?: {
    mission: {
      mission_id: string;
      prompt: string;
      is_active: boolean;
      capture_kind?: string | null;
      mission_type?: PapicMissionType;
      title?: string | null;
      clip_seconds?: number | null;
      vendor_name?: string | null;
    } | null;
  } | null;
}) {
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<ChallengeCategory | 'all'>('all');
  const [kind, setKind] = useState<'all' | 'photo' | 'clip'>('all');
  const [read, setRead] = useState<Read>('loading');
  // ✍ The sheet's second state: Write a challenge (approved 2026-12-05) — in place, never a pop-up on a pop-up.
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!open) setWriting(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setRead('loading');
    const t = setTimeout(() => {
      fetchPickerRows(createClient(), eventType, new Set(taken), {
        q: sanitizeQuery(q),
        category: category === 'all' ? null : category,
        kind: kind === 'all' ? null : kind,
      })
        .then((r) => {
          if (live) setRead(r.readable ? { rows: r.rows, total: r.total } : 'unread');
        })
        .catch(() => {
          if (live) setRead('unread');
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, q, category, kind, eventType, taken]);

  const replacing = slot?.mission ?? null;
  const ret = (
    <>
      {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
      {replacing ? <input type="hidden" name="replace_mission_id" value={replacing.mission_id} /> : null}
    </>
  );
  // A chosen replacement turns on if there is room besides the one it replaces — the server decides; never "full" here.
  const capped = slot ? false : full;
  const heading = writing ? 'Write a challenge' : slot ? 'Choose a challenge' : 'Add a challenge';

  const sheet = open ? (
    <Sheet open onClose={() => setOpen(false)} labelledById={headingId} title={heading} wide>
      <div className="flex flex-col gap-3 px-4 pb-6 pt-3" data-papic-challenge-sheet="">
        <h2 id={headingId} className="text-[19px] font-semibold tracking-tight text-ink">
          {heading}
        </h2>
        {replacing ? (
          <p className="text-[13px] text-ink/70" data-papic-challenge-replacing="">
            In place of “{displayChallengePrompt(replacing.prompt)}” — photos already taken keep it.
          </p>
        ) : null}
        {writing ? (
          <WriteChallengeForm eventId={eventId} hidden={ret} onCancel={() => setWriting(false)} />
        ) : (
        <>
        {capped ? (
          <p role="status" className="text-[13px] text-terracotta-700" data-papic-challenge-full="">
            10 are running — the most an event can have. Turn one off first.
          </p>
        ) : null}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search challenges"
          aria-label="Search challenges"
          className="h-10 rounded-full border border-ink/15 bg-paper px-4 text-[14px] text-ink placeholder:text-ink/40"
        />
        <div className="flex flex-wrap items-center gap-2">
          <PickMenu
            label="Category"
            value={category}
            options={[{ key: 'all', label: 'Every category' }, ...CATEGORY_ORDER.map((c) => ({ key: c, label: CATEGORY_LABELS[c] }))]}
            onPick={(k) => setCategory(k as ChallengeCategory | 'all')}
            dataAttr="data-papic-challenge-category"
            compact
          />
          <PickMenu
            label="Photo or clip"
            value={kind}
            options={[
              { key: 'all', label: 'Photo or clip' },
              { key: 'photo', label: 'Photo' },
              { key: 'clip', label: 'Clip' },
            ]}
            onPick={(k) => setKind(k as 'all' | 'photo' | 'clip')}
            dataAttr="data-papic-challenge-kind"
            compact
          />
        </div>
        {read === 'loading' ? (
          <p className="text-[13px] text-ink/70" aria-live="polite">
            Loading challenges…
          </p>
        ) : read === 'unread' ? (
          <p role="status" className="text-[13px] text-ink/70">
            We couldn’t load the challenges just now. Nothing changed — try again.
          </p>
        ) : (
          <>
            <p className="text-[12.5px] text-ink/70">
              {formatCount(read.rows.length)} of {formatCount(read.total)}
            </p>
            {read.rows.length === 0 ? (
              <p className="text-[13px] text-ink/70">No challenge matches — try another search.</p>
            ) : (
              <ul className="divide-y divide-ink/10" data-papic-challenge-library="">
                {read.rows.map((r) => (
                  <li key={r.library_id}>
                    <PapicStayForm door="addLibraryChallengeAction" action={addLibraryChallengeAction} className="flex items-center gap-3 py-2.5">
                      <input type="hidden" name="event_id" value={eventId} />
                      <input type="hidden" name="library_id" value={String(r.library_id)} />
                      {ret}
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] text-ink">
                          {r.title}
                          <span className="ml-1.5 inline-block rounded-full bg-ink/10 px-1.5 py-0.5 align-middle text-[12px] font-medium uppercase tracking-[0.08em] text-ink/70">
                            {r.capture_kind === 'clip' ? 'Clip' : 'Photo'}
                          </span>
                        </span>
                        <span className="block text-[12.5px] text-ink/70">{displayChallengePrompt(r.prompt)}</span>
                      </span>
                      <SubmitButton className="inline-flex h-10 shrink-0 items-center rounded-full border border-ink/15 px-4 text-[13px] font-medium text-ink hover:bg-ink/5 disabled:opacity-45" disabled={capped}>
                        {slot ? 'Choose' : 'Add'}
                      </SubmitButton>
                    </PapicStayForm>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="border-t border-ink/10 pt-3">
          <ActionButton
            tone="neutral"
            icon={PenLine}
            label={slot ? 'Or write your own' : 'Write a challenge'}
            onClick={() => setWriting(true)}
            data-papic-challenge-write=""
          />
        </div>
        </>
        )}
      </div>
    </Sheet>
  ) : null;

  if (slot) {
    // 🎚 THE ROW ITSELF IS THE PRESS — its name (or "Choose a challenge"), 44 px tall, opening this sheet in place.
    const m = slot.mission;
    return (
      <>
        {m ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`${displayChallengePrompt(m.prompt)}. ${m.is_active ? 'Live' : 'Off'}. Tap to change it`}
            className={`pc-tile pc-k-${m.mission_type ?? 'prompt'}`}
            data-off={m.is_active ? undefined : ''}
            data-papic-challenge-choose="change"
          >
            <TileFace
              plain
              type={m.mission_type ?? 'prompt'}
              title={challengeTitle({ prompt: m.prompt, mission_type: m.mission_type ?? 'prompt', vendor_name: m.vendor_name ?? null, title: m.title ?? null })}
              need={(() => {
                const n = challengeNeed({ capture_kind: (m.capture_kind as CaptureKind | null) ?? null, mission_type: m.mission_type ?? 'prompt', clip_seconds: m.clip_seconds ?? null });
                return { words: needWords(n), need: n };
              })()}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            className="pc-tile pc-addtile"
            data-papic-challenge-choose="empty"
          >
            <span className="pc-addic" aria-hidden>
              <Plus strokeWidth={2.6} />
            </span>
            Choose a challenge
          </button>
        )}
        {sheet && typeof document !== 'undefined' ? createPortal(sheet, document.body) : null}
      </>
    );
  }

  return (
    <>
      <ActionButton
        tone="neutral"
        icon={<Plus aria-hidden="true" strokeWidth={1.9} />}
        label="Add a challenge"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="papic-challenge-add"
      />
      {sheet && typeof document !== 'undefined' ? createPortal(sheet, document.body) : null}
    </>
  );
}
