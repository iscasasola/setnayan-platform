'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { BellRing, ChevronRight, CircleHelp } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Count } from '@/components/count';
import { formatCount } from '@/lib/format-number';
import type { ReplyFilter } from '@/lib/guest-roster-view';
import styles from './guests-screen.module.css';

/**
 * guests-needs-you.tsx — 🙋 THE "NEEDS YOU" GROUP ON TOP OF THE GUEST LIST (owner 1 Dec 2026, DECISION_LOG
 * "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/` frame G1; brief
 * `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.2).
 *
 * Made ONLY of filters the list already has — no new rule:
 *   · To invite · n      — `isToInvite` (the Show filter `toinvite`); "Send n invites" (the ONE send run) rides its head.
 *   · No reply · n       — the Show filter `awaiting` (`awaitsReply`: not answered, not still to invite) — the SAME set
 *                          the count line's "N no reply" says, so nobody is drawn twice and the two numbers are one;
 *                          "Nudge" opens the same send run on just them.
 *   · Asking to join · n — the requests waiting (Guests ⚙ › Requests to join); only when more than none.
 * The whole group hides when all three are empty. Each head shows its first few names; "See all" is the filter itself.
 * The screen hands in the rows, already counted off the same roster the list draws. 🔒 guests/needs-you-is-made-of-filters.test.ts
 */

/** How many names each head shows before "See all" (the drawing draws three). */
export const NEEDS_YOU_ROWS = 3;

export type NeedsYouRow = { id: string; name: string; initials: string };

export function GuestsNeedsYou({
  toInvite,
  noReply,
  asking,
  sendAction,
  nudgeHref,
  onSeeAll,
  onOpen,
}: {
  toInvite: readonly NeedsYouRow[];
  noReply: readonly NeedsYouRow[];
  /** The requests waiting — null when there is no way to answer them here (a helper), or none waiting. */
  asking: { count: number; href: string; onOpen: (() => void) | null } | null;
  /** The summary's own "Send n invites" door (`data-roster-to-invite`), or null for a viewer who may not send. */
  sendAction: ReactNode;
  /** The send run on the no-reply guests, or null for a viewer who may not send. */
  nudgeHref: string | null;
  onSeeAll: (f: ReplyFilter) => void;
  onOpen: (id: string, el: HTMLElement) => void;
}) {
  const askingOn = asking !== null && asking.count > 0;
  if (toInvite.length === 0 && noReply.length === 0 && !askingOn) return null;
  return (
    <section className="pb-2" data-guests-needs-you="" aria-labelledby="gs-needs-you">
      <h2 id="gs-needs-you" className="px-1 pb-1 pt-2 text-sn-md font-semibold text-ink/60">
        Needs you
      </h2>
      <div className="sn-frame sn-frame-flush" data-needs-you-frame="">
        {toInvite.length > 0 ? (
          <NeedsHead filter="toinvite" word="To invite" count={toInvite.length} action={sendAction} />
        ) : null}
        {toInvite.length > 0 ? <Rows rows={toInvite} line="No invitation yet" filter="toinvite" onSeeAll={onSeeAll} onOpen={onOpen} /> : null}
        {noReply.length > 0 ? (
          <NeedsHead
            filter="awaiting"
            word="No reply"
            count={noReply.length}
            action={
              nudgeHref ? (
                <ActionButton tone="neutral" icon={BellRing} label="Nudge" href={nudgeHref} data-needs-you-nudge="" />
              ) : null
            }
          />
        ) : null}
        {noReply.length > 0 ? <Rows rows={noReply} line="Invited · no answer yet" filter="awaiting" mark onSeeAll={onSeeAll} onOpen={onOpen} /> : null}
        {askingOn && asking ? (
          <div className="flex min-h-11 items-center gap-2 px-4 py-2" data-needs-you-head="asking">
            <span className="min-w-0 flex-1 text-sn-base font-semibold text-ink">
              Asking to join <span className="font-mono text-sn-sm text-ink/55"><Count value={asking.count} id="gs-needs-asking" /></span>
            </span>
            <Link
              href={asking.href}
              className="sn-press sn-hit inline-flex min-h-11 items-center gap-1 text-sn-md font-medium text-mulberry"
              data-needs-you-asking=""
              onClick={
                asking.onOpen
                  ? (e) => {
                      e.preventDefault();
                      asking.onOpen?.();
                    }
                  : undefined
              }
            >
              {formatCount(asking.count)} waiting
              <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2.2} />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function NeedsHead({ filter, word, count, action }: { filter: ReplyFilter; word: string; count: number; action: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-2 border-t border-ink/10 px-4 py-2 first:border-t-0" data-needs-you-head={filter}>
      <span className="min-w-0 flex-1 text-sn-base font-semibold text-ink">
        {word} <span className="font-mono text-sn-sm text-ink/55"><Count value={count} id={`gs-needs-${filter}`} /></span>
      </span>
      {action}
    </div>
  );
}

function Rows({
  rows,
  line,
  filter,
  mark = false,
  onSeeAll,
  onOpen,
}: {
  rows: readonly NeedsYouRow[];
  line: string;
  filter: ReplyFilter;
  mark?: boolean;
  onSeeAll: (f: ReplyFilter) => void;
  onOpen: (id: string, el: HTMLElement) => void;
}) {
  const more = rows.length - NEEDS_YOU_ROWS;
  return (
    <ul className="px-4" data-needs-you-rows={filter}>
      {rows.slice(0, NEEDS_YOU_ROWS).map((r) => (
        <li key={r.id}>
          <button
            type="button"
            className="sn-press flex min-h-11 w-full items-center gap-3 py-2 text-left"
            onClick={(e) => onOpen(r.id, e.currentTarget)}
            data-needs-you-row={r.id}
          >
            <span aria-hidden className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-sn-xs font-semibold text-ink/70">
              {r.initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sn-base font-medium text-ink">{r.name}</span>
              <span className="block truncate text-sn-sm text-ink/55">{line}</span>
            </span>
            {mark ? <CircleHelp aria-hidden className={`h-4 w-4 shrink-0 ${styles.sumWait ?? ''}`} strokeWidth={2} /> : null}
          </button>
        </li>
      ))}
      {more > 0 ? (
        <li>
          <button
            type="button"
            className="sn-press flex min-h-11 w-full items-center gap-1 py-2 text-left text-sn-md font-medium text-mulberry"
            onClick={() => onSeeAll(filter)}
            data-needs-you-see-all={filter}
          >
            See all
            <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </li>
      ) : null}
    </ul>
  );
}
