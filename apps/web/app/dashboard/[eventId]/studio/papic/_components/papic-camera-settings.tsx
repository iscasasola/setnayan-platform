import { eventDateWords } from '@/lib/event-date-words';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { asPapicStyle, papicStyleMeta } from '@/lib/papic-photo-styles';
import { PAPIC_UNTIL_WORDS, SEAT_CAMERAS_WHO } from '@/lib/papic-glance';
import { papicDayWords, papicSpanWords } from '@/lib/papic-home-card';
import { GuestContributionsCard } from './guest-contributions-card';
import type { ReactNode } from 'react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { InfoTip } from '@/app/_components/info-tip';
import { papicIsOn } from '@/lib/event-answers';
import { formatCount } from '@/lib/format-number';
import {
  resolveStoredWindow,
  formatWindowSummary,
  formatPapicDayInWords,
  captureWindowState,
} from '@/lib/papic-window';
import PapicWindowPicker from '../papic-window-picker';
import StylePicker from '../style-picker';
import { CoupleChallengesManager } from '../couple-challenges-manager';
import { VendorChallengesApproval } from '../vendor-challenges-approval';
import { SettingRow } from './setting-row';
import { readPapicHead } from './guest-cameras-choice';
import { PapicHeadPicker } from './papic-head-picker';
import { FaceTaggingChoice } from './face-tagging-choice';
import { FaceBlockingCount } from './face-blocking-count';
import { GuestAllotmentsChoice } from './guest-allotments-choice';
import { PhoneUploadsChoice } from './phone-uploads-choice';
import type { PapicCardSeat } from '@/lib/papic-home-href';
import { papicWaitsForTheDayWords } from '@/lib/papic-waits-for-the-day';
import { CAMERAS_UNREAD, papicGuestCamerasLine, papicHeadHints } from '@/lib/papic-guest-cameras-line';

/**
 * papic-camera-settings.tsx — PAPIC, THE CAMERA, IN THE OWNER'S ORDER (owner 2026-10-23: *"Papic holds: Filter,
 * Credits per guest, face tagging, face blocking, challenge"*; approved `prototypes/papic_controller_one_page_2026-10-23.html`):
 *
 *   the one line — Papic [switch] · the dates
 *   (credits: Total · Used · Remaining — when the caller hands them over)
 *   Settings — Filter · Credits per guest · "Each guest's camera is on their guest card ›" · Face tagging · Face blocking
 *   (When guests can shoot is the card's HEAD switch once Papic is on — owner 2026-10-30, `PapicHeadControl` below)
 *   Challenges
 *
 * ONE component, two seats: Home's Papic card draws it UNDER the card when it opens (owner, 23 Oct: *"expanding opens
 * the rest of the settings under it not open a new page"*), and `/studio/papic` draws it for old links. The switch is
 * the event's own `papic_on` answer (the capture gate reads it) — never a second on/off.
 *
 * 👥 EVENT-WIDE SETTINGS, THE SAME ON BOTH SEATS (owner rulings 2026-10-23/24): "Each guest, at most ___" — the
 * event-wide limit — is in the card; each guest card overrides it for one person, and holds their face switches. The
 * seat only decides where a save lands (Home or this page).
 */
const COUNTER_FRAME = 'grid grid-cols-3 overflow-hidden rounded-2xl border border-ink/10 text-center'; // no-card-ok: the approved controller's counter frame (owner 2026-10-24)

export async function PapicCameraSettings({
  eventId,
  credits = null,
  seat = 'page',
  buy = null,
}: {
  eventId: string;
  /** 'memories' — under the Papic card in Memories (its seat since 2026-11-08; saves land back there); 'home' — Today
   *  (kept for the old seat); 'page' — `/studio/papic` (saves land there). */
  seat?: PapicCardSeat | 'page';
  /** The filled "+ Add more" — the shipped sheet, built by the caller (web, or Apple's in the app); null: not offered. */
  buy?: ReactNode;
  /** What the pot holds and has left — null when not measured (the counter then says "—", never 0). */
  credits?: { total: number | null; left: number | null } | null;
}) {
  const supabase = await createClient();
  // 📅 date_mode … event_days: the couple's still-open date (EB-191) — named in the "switches on"
  // line, never read as the day. ONE string literal: a concatenated select defeats Supabase's typing.
  const { data: ev, error } = await supabase
    .from('events')
    .select(
      'event_type, event_date, event_date_precision, event_end_date, papic_window_start, papic_window_end, papic_style, papic_on, date_mode, date_candidates, date_window_start, date_window_end, date_months, event_days',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) logQueryError('PapicCameraSettings.event', error, { eventId }, 'graceful_degrade');
  if (!ev) {
    return (
      <p role="status" className="py-3 text-[13px] text-ink/70" data-papic-settings-unread="">
        We couldn’t load your Papic settings just now. Nothing has changed — refresh to try again.
      </p>
    );
  }
  const win = resolveStoredWindow({
    windowStart: (ev.papic_window_start as string | null) ?? null,
    windowEnd: (ev.papic_window_end as string | null) ?? null,
    eventDate: (ev.event_date as string | null) ?? null,
    eventDatePrecision: (ev.event_date_precision as string | null) ?? null,
    eventEndDate: (ev.event_end_date as string | null) ?? null,
    eventType: (ev.event_type as string | null) ?? null,
  });
  const windowState = win.startDate ? captureWindowState(win.startDate, win.endIso) : null;
  // 📷 The head's one control (Off · On — event day · On — everyone, now) — what its position means, for the ⓘ.
  const head = await readPapicHead(eventId, papicIsOn((ev as { papic_on?: unknown }).papic_on));
  // The window's line under the counter (the approved controller: "● Open now · until 12 hours after your day").
  const windowWords = (() => {
    const on = formatPapicDayInWords(win.startDate);
    if (!on) return papicWaitsForTheDayWords(ev as Record<string, unknown>, head.dates ? papicGuestCamerasLine(head, head.dates, Date.now()) : CAMERAS_UNREAD);
    if (windowState === 'closed') return 'Closed · your day has passed';
    const from = win.startDate ? papicDayWords(`${win.startDate}T00:00:00+08:00`) : on;
    /* 👥 WHOSE CAMERAS (walkthrough 4, 1 Dec 2026): this is the seat window — the couple's and their suppliers' cameras.
       Bare, "On from Sun, Sep 13" read as the guests' cameras, which open on the event day (the Papic head line). */
    return `${windowState === 'not_started' ? `${SEAT_CAMERAS_WHO} turn on ${on}` : `${SEAT_CAMERAS_WHO} on from ${from}`} · ${PAPIC_UNTIL_WORDS}`;
  })();
  // The dates as the controller says them — "Sat, Dec 12 → Sun, Dec 13, 12 noon" (the venue's clock).
  // Only a month or a year picked: "Fri, Jan 1 → July 2027", never a closing day counted from it.
  const spanWords = !win.startDate
    ? null
    : win.dayKnown
      ? papicSpanWords(`${win.startDate}T00:00:00+08:00`, win.endIso)
      : `${papicDayWords(`${win.startDate}T00:00:00+08:00`)} → ${eventDateWords(ev.event_date as string | null, ev.event_date_precision as string | null)}`;
  const papicStyle = ((ev.papic_style as string | null) ?? 'ORIG') as string;
  // The look's human name for the row — DERIVED from the style table, never a second copy of the five words.
  const styleLabel = papicStyleMeta(asPapicStyle(papicStyle)).label;
  // "Original" spelled out (the approved controller) — the table's short "Orig" is the camera's chip.
  const papicStyleLabel = styleLabel === 'Orig' ? 'Original' : styleLabel;
  const total = credits?.total ?? null;
  const left = credits?.left ?? null;
  const used = total !== null && left !== null ? Math.max(0, total - left) : null;

  return (
    <div className="flex flex-col gap-6 [&_.font-mono]:font-sans" data-papic-camera-settings="">
      {/* (1)+(2) THE CONTROLLER'S TOP, AS APPROVED (`prototypes/papic_controller_one_page_2026-10-23.html`, owner
          2026-10-24 "make it match"): "Papic ⓘ" and its switch (no second "Papic" beside it) · the dates in words ·
          the framed counter (Remaining in green) · the meter · the window's line · the filled Add more · what guests
          chipped in. The house fonts throughout — no mono on this card. */}
      <section className="flex flex-col gap-3" data-papic-top-line="">
        {win.startDate && spanWords ? (
          <div className="flex items-center gap-2" data-papic-dates="">
            <SettingRow label={spanWords} value="" sheetTitle="Change dates" bare>
              <PapicWindowPicker
                returnTo={seat === 'page' ? null : seat}
                eventId={eventId}
                eventType={(ev.event_type as string | null) ?? null}
                eventDate={(ev.event_date as string | null) ?? null}
                eventDatePrecision={(ev.event_date_precision as string | null) ?? null}
                eventEndDate={(ev.event_end_date as string | null) ?? null}
                windowStart={(ev.papic_window_start as string | null) ?? null}
                windowEnd={(ev.papic_window_end as string | null) ?? null}
                windowIsSet={!!(ev.papic_window_start && ev.papic_window_end)}
                days={win.days}
                summary={win.dayKnown ? formatWindowSummary(win.startDate, win.endDate) : spanWords ?? ''}
              />
            </SettingRow>
            <InfoTip label="" align="end">
              The dropdown beside the card&rsquo;s ⌄ is Papic: Off — nothing can be captured and your credits stay; On —
              every guest&rsquo;s invite QR is a camera and the one code works. Turning Papic on or off takes effect when
              you tap Done in your Event Hub Maker (it is also in Event Details › Photos from guests).{' '}
              {head.detail ? `${head.detail} ` : null}
              These dates fill in by themselves — up to 6 months before your day, then 12 hours after it ends. Tap them to
              open the cameras earlier or later.
            </InfoTip>
          </div>
        ) : null}

        {credits ? (
          <>
            <dl className={COUNTER_FRAME} data-papic-counter="">
              {(
                [
                  ['Total', total],
                  ['Used', used],
                  ['Remaining', left],
                ] as const
              ).map(([k, v], i) => (
                <div key={k} className={`py-3 ${i > 0 ? 'border-l border-ink/10' : ''}`}>
                  <dt className="text-[12px] font-medium uppercase tracking-[0.12em] text-ink/70">{k}</dt>
                  <dd className={`mt-1 text-[22px] font-semibold ${k === 'Remaining' ? 'text-success-700' : 'text-ink'}`} data-papic-counter-value={k.toLowerCase()}>
                    {v === null ? '—' : formatCount(v)}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="h-2 overflow-hidden rounded-full bg-ink/10" aria-hidden data-papic-counter-meter="">
              <div className="h-full rounded-full bg-success-600" style={{ width: `${total && left !== null && total > 0 ? Math.max(0, Math.min(100, Math.round((left / total) * 100))) : 0}%` }} />
            </div>
          </>
        ) : null}
        <p className="flex items-center gap-2 text-[14px] text-ink/75" data-papic-window-line="">
          <span aria-hidden className={`h-2 w-2 rounded-full ${windowState === 'open' ? 'bg-success-600' : 'bg-ink/30'}`} />
          {windowWords}
        </p>
        {buy ? <div className="flex" data-papic-add-more="">{buy}</div> : null}
        {/* NOTIFICATION ONLY — the host is told what guests chipped in, not asked. */}
        <GuestContributionsCard eventId={eventId} />
      </section>

      {/* (3) SETTINGS — his five, flat: every control on its line, every explanation in its ⓘ. */}
      <section className="flex flex-col gap-3" data-papic-settings="">
        <h2 className="flex items-center gap-3 pt-2 text-[12px] font-medium uppercase tracking-[0.18em] text-ink/70 before:h-px before:flex-1 before:bg-ink/10 after:h-px after:flex-1 after:bg-ink/10">Settings</h2>
        {/* 🎨 THE FILTER — the approved controller's Filter A (`style-picker.tsx` variant="strip"): five looks across
            one row, the current one marked, one tap saves. Not the 2×3 cards (they made Home's card a screen and a half
            long, walk 2026-10-24) and not a copy of the picker — the SAME forms, drawn small. The word for the current
            look rides the line (derived from the style table). */}
        <div className="flex flex-col gap-2" data-papic-setting="filter">
          <div className="flex items-baseline justify-between gap-3">
            <InfoTip label="Filter" labelClassName="text-[15px] font-semibold text-ink" align="start">
              One look for your whole event. Every photo your guests and suppliers capture gets it on the camera, so your
              Memories feel like one set. Guests cannot change it.
            </InfoTip>
            <span className="truncate text-[12.5px] text-ink/70" data-papic-filter-now="">{papicStyleLabel} · every camera</span>
          </div>
          <StylePicker variant="strip" returnTo={seat === 'page' ? null : seat} eventId={eventId} current={papicStyle} />
        </div>
        {/* In the approved sketch's order (owner "Yes", 2026-10-24): Credits per guest (event-wide) · the one door to
            the guest cards · the event's Face tagging switch · Face blocking. "When guests can shoot" is NOT a row here
            any more (owner 2026-10-30): it is the card's head switch once Papic is on — one control per fact. */}
        <div className="divide-y divide-ink/10">
          <GuestAllotmentsChoice eventId={eventId} variant="row" eventWide returnTo={seat === 'page' ? null : seat} />
          <Link
            href={`/dashboard/${eventId}/guests`}
            className="flex min-h-11 items-center justify-between gap-3 py-3 text-[15px] text-ink"
            data-papic-guest-card-door=""
          >
            <span>
              Each guest’s camera is on their guest card
              <span className="block text-[12.5px] text-ink/70">Their own number · face tagging · face blocking</span>
            </span>
            <ChevronRight aria-hidden className="h-4 w-4 text-ink/70" strokeWidth={1.9} />
          </Link>
          <FaceTaggingChoice eventId={eventId} variant="row" returnTo={seat === 'page' ? null : seat} subLine="set per guest on their guest card" />
          {/* Face blocking — a COUNT, never a switch (owner 2026-10-24: "each guest's wish is always honoured"). */}
          <FaceBlockingCount eventId={eventId} />
          {/* 📲 Photos from guests' phones (guest upload v2, approved 2026-11-13) — Right away / After I check. */}
          <PhoneUploadsChoice eventId={eventId} />
        </div>
      </section>

      {/* (4) CHALLENGES — the board guests see, and what a supplier asks to add. */}
      <div className="border-t border-ink/10 pt-1">
        <CoupleChallengesManager eventId={eventId} inCard returnTo={seat === 'page' ? null : seat} />
      </div>
      <VendorChallengesApproval eventId={eventId} />
    </div>
  );
}

/**
 * 📷 THE CARD'S HEAD — ONE DROPDOWN, THREE POSITIONS (owner 2026-10-30: *"actually the switch on event home should be the
 * let everybody shoot now function"* · *"If we cannot turn it off, then maybe assign partial turn on?"*):
 * Off · On — event day · On — everyone, now (`PapicHeadPicker`, rules in `lib/papic-shoot-now.ts`). It replaces the
 * Papic switch that sat here (2026-10-24). ⚡ Live since 2026-11-22 (no Apply): both columns go through `setPapicGuestCaptureEarly`.
 * Papic on/off also stays in Event Details › Photos from guests and the Maker's Your info.
 *
 * `papicOn` is the LIVE `events.papic_on` Home already read. Held by `home-papic-head-is-shoot-now.test.ts`.
 */
export async function PapicHeadControl({ eventId, papicOn }: { eventId: string; papicOn: boolean | null }) {
  const head = await readPapicHead(eventId, papicOn);
  return <PapicHeadPicker eventId={eventId} live={head.live} early={head.early} hints={papicHeadHints(head.dates, Date.now())} />;
}

/**
 * The line under the card's title — since 2026-11-20 (owner, "memories approved") the ONE state line: what the guest gate
 * answers for the head's position ("Guests’ cameras open Fri 18 Dec" · "… are open now" · "… are off"), honestly ("… after
 * you Apply" while the draft waits; "Couldn’t check just now" when a fact is unread). `lib/papic-guest-cameras-line.ts`.
 */
export async function PapicHeadLine({ eventId, papicOn }: { eventId: string; papicOn: boolean | null }) {
  const head = await readPapicHead(eventId, papicOn);
  return <>{head.dates ? papicGuestCamerasLine(head, head.dates, Date.now()) : CAMERAS_UNREAD}</>;
}
