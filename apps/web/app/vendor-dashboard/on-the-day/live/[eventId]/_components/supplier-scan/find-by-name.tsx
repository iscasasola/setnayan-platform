'use client';

/**
 * 🔎 FIND BY NAME — the scanner's way in for a guest whose QR will not read (fault B2; owner 9 Dec 2026 "Yes, add it",
 * "First name + last initial", "No, name search only"). One quiet button on the Scanner opens this house Sheet: a
 * search field, then up to 10 of THIS event's guests. Picking one claims through the SAME claim op as a camera scan
 * (`supplierScan({ op: 'claim', via: 'manual' })` in the scanner's own `send`) — the same number, answer line, offline
 * queue and refusals. Nothing is decided here.
 *
 * The look is the host Check-in desk's name search (a magnifier in the field, one row per guest), in the house pieces:
 * `.input-field`, `ActionButton`, the `Sk` skeleton. A plain supplier sees "Ana R."; a coordinator the hosts approved
 * sees the full name they already read (the action decides, under the guest list's own RLS).
 *
 * HONEST STATES — four, never alike:
 *   · fewer than 2 letters → what to type;
 *   · searching → skeleton rows in the result row's own shape (no spinner);
 *   · searched, nobody → "No guest of this event matches “…”";
 *   · the search FAILED (refused, no signal, the request died) → the reason + Try again — never "no guests".
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { RotateCw, Search, UserRound } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { FIND_MIN_CHARS, type FoundGuest } from '@/lib/supplier-scan';
import { supplierScan } from '@/app/_actions/supplier-scan-actions';

/** The search waits this long after the last letter before it asks the server. */
const FIND_WAIT_MS = 320;

export const FIND_TYPE_MORE = `Type at least ${FIND_MIN_CHARS} letters of their first name.`;
export const FIND_NO_SIGNAL = 'No signal — finding a guest needs internet. Scan their QR, or try again when you’re back online.';
export const FIND_FAILED = 'Couldn’t search just now. Try again.';

type Found =
  | { state: 'idle' }
  | { state: 'searching'; query: string }
  | { state: 'found'; query: string; guests: FoundGuest[] }
  | { state: 'failed'; query: string; error: string };

export function FindByName({
  open,
  onClose,
  eventId,
  coverageId,
  service,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  coverageId: number;
  /** The service on screen ("Photo booth") — the claim counts for it. */
  service: string;
  onPick: (guest: FoundGuest) => void;
}) {
  const headingId = useId();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found>({ state: 'idle' });
  // Only the newest search may answer: an older reply arriving late never replaces a newer one.
  const asked = useRef(0);

  const search = useCallback(
    async (q: string) => {
      const ticket = ++asked.current;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setFound({ state: 'failed', query: q, error: FIND_NO_SIGNAL });
        return;
      }
      setFound({ state: 'searching', query: q });
      try {
        const reply = await supplierScan({ op: 'find', eventId, coverageId, query: q });
        if (ticket !== asked.current) return;
        if (reply.op !== 'find') {
          setFound({ state: 'failed', query: q, error: FIND_FAILED });
        } else if (reply.result.ok) {
          setFound({ state: 'found', query: q, guests: reply.result.guests });
        } else {
          setFound({ state: 'failed', query: q, error: reply.result.error });
        }
      } catch {
        // The request did not get through — say so; an empty list here would be a lie.
        if (ticket === asked.current) setFound({ state: 'failed', query: q, error: FIND_FAILED });
      }
    },
    [eventId, coverageId],
  );

  // As you type: a short pause, then the server's answer for the words on screen.
  useEffect(() => {
    const q = query.replace(/\s+/g, ' ').trim();
    if (q.length < FIND_MIN_CHARS) {
      asked.current++;
      setFound({ state: 'idle' });
      return;
    }
    const t = window.setTimeout(() => void search(q), FIND_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [query, search]);

  // A new service on screen, or the sheet closed: start clean.
  useEffect(() => {
    if (open) return;
    asked.current++;
    setQuery('');
    setFound({ state: 'idle' });
  }, [open, coverageId]);

  return (
    <Sheet open={open} onClose={onClose} labelledById={headingId} rise>
      <div className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2" data-supplier-scan-find-sheet={coverageId}>
        <h3 id={headingId} className="pr-12 text-sn-2xl font-bold text-ink">
          Find by name
        </h3>
        <p className="mb-3 mt-0.5 text-sn-md text-ink-soft">For {service} — a guest of this event whose QR won’t read.</p>

        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Their first name"
            aria-label="Search a guest by first name"
            autoComplete="off"
            enterKeyHint="search"
            className="input-field w-full pl-9"
            data-supplier-scan-find-input=""
          />
        </div>

        <div className="mt-3 min-h-28" aria-live="polite" data-supplier-scan-find-state={found.state}>
          {found.state === 'idle' ? (
            <p className="text-sn-md text-ink-soft">{FIND_TYPE_MORE}</p>
          ) : found.state === 'searching' ? (
            <div aria-busy="true">
              <span className="sr-only">Searching…</span>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex min-h-14 items-center gap-3 px-1">
                  <Sk className="block h-8 w-8 rounded-full" />
                  <Sk className="block h-4 w-40 rounded-md" />
                </div>
              ))}
            </div>
          ) : found.state === 'failed' ? (
            <div role="alert" className="flex flex-wrap items-center gap-2" data-supplier-scan-find-failed="">
              <p className="min-w-0 flex-1 text-sn-md text-warn-700">{found.error}</p>
              <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={() => void search(found.query)} data-supplier-scan-find-retry="" />
            </div>
          ) : found.guests.length === 0 ? (
            <p className="text-sn-md text-ink-soft" data-supplier-scan-find-none="">
              No guest of this event matches “{found.query}”.
            </p>
          ) : (
            <ul className="divide-y divide-ink/10" data-supplier-scan-find-results="">
              {found.guests.map((g) => (
                <li key={g.guestId}>
                  <button
                    type="button"
                    onClick={() => onPick(g)}
                    className="flex min-h-14 w-full items-center gap-3 px-1 py-2.5 text-left"
                    data-supplier-scan-find-guest=""
                  >
                    <UserRound aria-hidden className="h-5 w-5 flex-none text-ink-soft" strokeWidth={1.8} />
                    <span className="min-w-0 flex-1 truncate text-sn-lg font-medium text-ink">{g.name}</span>
                    <span className="flex-none text-sn-md font-semibold text-terracotta">Claim</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}
