'use client';

import { useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, MessageCircle, Music, Send, UtensilsCrossed } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import type { MenuMoment } from '@/lib/print-pieces';
import { DAY_MESSAGE_COPY, DAY_MESSAGE_MAX, dayMessageDoorLabel, dayMessageLineFor, type DayMessageTo } from '@/lib/guest-day-message-rule';
import { SongRequestCard } from './song-request-card';

/**
 * 🚪 THE DAY'S ONE-LINE DOORS ON LIVE (the day template, owner-approved 8 Dec 2026; PR #8894 PLAN §2–§3): a quiet row
 * with an icon, a word and a line under it, that opens the shipped piece in the app's one Sheet — so Live stays short.
 *
 *   SongDoor  "Ask the band for a song" → the shipped song card (`SongRequestCard`), its own words and states.
 *   MenuDoor  "Now serving · Dinner" (only while a course is on) → that course, and a door to the whole menu on Details.
 *   DayMessageDoor  "Message the coordinator" (or, with none, "Message the hosts") → a short message, sent in the app
 *             (PLAN §5.3; POST /api/guest/day-message). No call button.
 */
function DoorRow({
  icon,
  title,
  line,
  onOpen,
  id,
  door,
}: {
  icon: ReactNode;
  title: string;
  line?: string | null;
  onOpen: () => void;
  id?: string;
  door: string;
}) {
  return (
    <button
      type="button"
      id={id}
      onClick={onOpen}
      aria-haspopup="dialog"
      data-day-door={door}
      className="flex min-h-14 w-full scroll-mt-24 items-center gap-3 border-b border-ink/12 py-3 text-left transition-transform duration-sn-micro active:scale-[.99]"
    >
      <span aria-hidden className="shrink-0 text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sn-xl font-semibold text-ink">{title}</span>
        {line ? <span className="block truncate text-sn-lg text-ink/70">{line}</span> : null}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.9} />
    </button>
  );
}

export const SONG_DOOR_WORDS = { title: 'Ask the band for a song' } as const;

/** 🎵 The song card, behind a one-line door. `#song-request` stays the door's anchor, so every old link still lands. */
export function SongDoor({ paused }: { paused: boolean }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  return (
    <>
      <DoorRow
        door="song"
        id="song-request"
        icon={<Music className="h-5 w-5" strokeWidth={1.9} />}
        title={SONG_DOOR_WORDS.title}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <div className="px-4 pb-6 pt-2">
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {SONG_DOOR_WORDS.title}
          </h2>
          <SongRequestCard paused={paused} bare />
        </div>
      </Sheet>
    </>
  );
}

/** "Lechon, kare-kare and 3 more" — the course's first two dishes and how many follow. */
export function dishesLine(dishes: readonly string[]): string | null {
  if (dishes.length === 0) return null;
  if (dishes.length <= 2) return dishes.join(dishes.length === 2 ? ' and ' : '');
  return `${dishes[0]}, ${dishes[1]} and ${dishes.length - 2} more`;
}

/** 🍽 The course being served, behind a one-line door; the whole menu stays on Details (`detailsHref`). */
export function MenuDoor({ course, detailsHref }: { course: MenuMoment; detailsHref: string }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const title = course.title ? `Now serving · ${course.title}` : 'Now serving';
  return (
    <>
      <DoorRow
        door="menu"
        icon={<UtensilsCrossed className="h-5 w-5" strokeWidth={1.9} />}
        title={title}
        line={dishesLine(course.dishes)}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <div className="space-y-3 px-4 pb-6 pt-2">
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {title}
          </h2>
          <ul className="space-y-1 text-sn-lg text-ink">
            {course.dishes.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <Link href={detailsHref} onClick={() => setOpen(false)} className="inline-flex min-h-[44px] items-center text-sn-lg font-semibold text-ink underline underline-offset-4">
            See the whole menu
          </Link>
        </div>
      </Sheet>
    </>
  );
}

/**
 * 💬 MESSAGE THE COORDINATOR (owner-approved 8 Dec 2026, PLAN §5.3: "an in-app message … No call button"; with no
 * coordinator the same row messages the hosts). `to` is the database's one answer (`guest_day_message_goes_to`, read by
 * the page). Sent → the line says so and the box empties; refused → the line says why, and a failed send reads
 * "Not sent · tap to try again", never "Sent". The reply comes back as the coordinator's notice at
 * the top of the Event Hub: a page that is not the Hub passes `onTheHub={false}`, so the words send the guest there.
 */
export function DayMessageDoor({ to, eventId, id, onTheHub = true }: { to: DayMessageTo; eventId: string; id: string; onTheHub?: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [line, setLine] = useState<string | null>(null);
  const headingId = useId();
  const fieldId = useId();
  const title = dayMessageDoorLabel(to);
  const send = async () => {
    const body = text.trim();
    if (!body || state === 'sending') return;
    setState('sending');
    setLine(null);
    try {
      const res = await fetch('/api/guest/day-message', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // The event this door was drawn on: the route reads the pass for it, never another held one (review 1, B1).
        body: JSON.stringify({ body, event_id: eventId }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; to?: DayMessageTo; error?: string } | null;
      if (res.ok && json?.ok) {
        setState('sent');
        setText('');
        setLine(DAY_MESSAGE_COPY.sent(json.to ?? to, onTheHub));
        return;
      }
      setState('failed');
      setLine(dayMessageLineFor(json?.error));
    } catch {
      setState('failed');
      setLine(DAY_MESSAGE_COPY.failed);
    }
  };
  return (
    <>
      <DoorRow
        door="message"
        id={id}
        icon={<MessageCircle className="h-5 w-5" strokeWidth={1.9} />}
        title={title}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <form
          className="space-y-3 px-4 pb-6 pt-2"
          data-day-message={state}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {title}
          </h2>
          <label htmlFor={fieldId} className="sr-only">
            {DAY_MESSAGE_COPY.placeholder}
          </label>
          <textarea
            // field-ok: the guest Event Hub is the one self-styled surface (CLAUDE.md §3); a message box in its Sheet
            id={fieldId}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (state !== 'sending') setState('idle');
            }}
            maxLength={DAY_MESSAGE_MAX}
            rows={3}
            placeholder={DAY_MESSAGE_COPY.placeholder}
            className="input-field w-full resize-none"
          />
          {line ? (
            <p role="status" className={`text-sn-lg ${state === 'failed' ? 'text-terracotta-700' : 'text-ink/70'}`} data-day-message-line={state}>
              {line}
            </p>
          ) : null}
          <ActionButton
            type="submit"
            tone="brand"
            main
            icon={Send}
            label={DAY_MESSAGE_COPY.send}
            busy={state === 'sending' ? DAY_MESSAGE_COPY.sending : null}
            disabled={text.trim().length === 0}
            className="w-full"
          />
        </form>
      </Sheet>
    </>
  );
}

/** "Try again" for a day piece whose read failed: re-runs the page's reads on the server, keeping the guest's place. */
export function DayTryAgain() {
  const router = useRouter();
  const retry = () => {
    // one-render: keep (retry) — the guest's Try again on a read that failed; no write came before it.
    router.refresh();
  };
  return (
    <button type="button" onClick={retry} className="inline-flex min-h-[44px] items-center text-sn-lg font-semibold text-ink underline underline-offset-4">
      Try again
    </button>
  );
}
