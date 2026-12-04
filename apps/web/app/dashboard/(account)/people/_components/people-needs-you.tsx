'use client';

import type { ReactNode } from 'react';
import { ChevronRight, Send } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Count } from '@/components/count';
import type { RosterPerson } from '@/lib/people-roster';
// How many rows each head shows before "See all" — Guests' own number (the drawing draws three), never a second copy.
import { NEEDS_YOU_ROWS } from '@/app/dashboard/[eventId]/guests/_components/guests-needs-you';
import ps from './people-screen.module.css';

/**
 * people-needs-you.tsx — 🙋 THE "NEEDS YOU" GROUP ON TOP OF PEOPLE (owner 2 Dec 2026, DECISION_LOG "PEOPLE IS ONE
 * LIST: NEEDS YOU ON TOP"; drawing `prototypes/people_list_needs_you_2026-12-02/` frame 2). The Guests G1 shape
 * (`guests/_components/guests-needs-you.tsx`) with People's two states — no new rule, no new data:
 *   · Asking you · n        — `isRequestForMe` (connect requests + label asks), the SAME set the bar's People mark
 *                             counts; Accept / Decline stay on each row. "See all" is the shipped `asking` filter.
 *   · Waiting for them · n  — `isWaitingOnThem`; "Send again" on the head runs the shipped per-row resend on the set
 *                             (owner 2 Dec: same rules as Guests' Nudge — the shipped action, nothing added). "See all"
 *                             is the shipped `waiting` filter.
 * Each head hides at 0; the whole group hides when both are 0 (no empty state).
 * 🔒 people/people-needs-you-is-made-of-filters.test.ts
 */

export function PeopleNeedsYou({
  asking,
  waiting,
  askingRow,
  waitingRow,
  onSendAgain,
  sending,
  onSeeAll,
}: {
  asking: readonly RosterPerson[];
  waiting: readonly RosterPerson[];
  askingRow: (p: RosterPerson) => ReactNode;
  waitingRow: (p: RosterPerson) => ReactNode;
  /** The shipped resend, run on everyone waiting who can be sent again — null when nobody can. */
  onSendAgain: (() => void) | null;
  sending: boolean;
  onSeeAll: (f: 'asking' | 'waiting') => void;
}) {
  if (asking.length === 0 && waiting.length === 0) return null;
  return (
    <section className="pb-2" data-people-needs-you="" aria-labelledby="pp-needs-you">
      <h2 id="pp-needs-you" className="px-1 pb-1 pt-2 text-sn-md font-semibold text-ink/60">
        Needs you
      </h2>
      <div className="sn-frame sn-frame-flush" data-needs-you-frame="">
        {asking.length > 0 ? (
          <>
            <NeedsHead filter="asking" word="Asking you" count={asking.length} action={null} />
            <ul className="list-none" data-needs-you-rows="asking">
              {asking.slice(0, NEEDS_YOU_ROWS).map(askingRow)}
            </ul>
            <SeeAll more={asking.length > NEEDS_YOU_ROWS} filter="asking" onSeeAll={onSeeAll} />
          </>
        ) : null}
        {waiting.length > 0 ? (
          <>
            <NeedsHead
              filter="waiting"
              word="Waiting for them"
              count={waiting.length}
              action={
                onSendAgain ? (
                  <ActionButton
                    tone="info"
                    icon={Send}
                    label="Send again"
                    name="Send again to everyone waiting"
                    onClick={onSendAgain}
                    disabled={sending}
                    data-needs-you-send-again=""
                  />
                ) : null
              }
            />
            <div className={ps.needsRows} data-needs-you-rows="waiting">{waiting.slice(0, NEEDS_YOU_ROWS).map(waitingRow)}</div>
            <SeeAll more={waiting.length > NEEDS_YOU_ROWS} filter="waiting" onSeeAll={onSeeAll} />
          </>
        ) : null}
      </div>
    </section>
  );
}

function NeedsHead({ filter, word, count, action }: { filter: 'asking' | 'waiting'; word: string; count: number; action: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-2 border-t border-ink/10 px-4 py-2 first:border-t-0" data-needs-you-head={filter}>
      <span className="min-w-0 flex-1 text-sn-base font-semibold text-ink">
        {word} <span className="font-mono text-sn-sm text-ink/55"><Count value={count} id={`pp-needs-${filter}`} /></span>
      </span>
      {action}
    </div>
  );
}

function SeeAll({ more, filter, onSeeAll }: { more: boolean; filter: 'asking' | 'waiting'; onSeeAll: (f: 'asking' | 'waiting') => void }) {
  if (!more) return null;
  return (
    <button
      type="button"
      className="sn-press flex min-h-11 w-full items-center gap-1 px-4 py-2 text-left text-sn-md font-medium text-mulberry"
      onClick={() => onSeeAll(filter)}
      data-needs-you-see-all={filter}
    >
      See all
      <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2.2} />
    </button>
  );
}
