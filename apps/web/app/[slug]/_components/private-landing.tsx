import { publicEventPath } from '@/lib/public-event-url';
import type { WaitingRequest } from '@/lib/waiting-request.server';
import type { SetnayanMark } from '@/lib/setnayan-mark-by-plan';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { resolveHubTheme } from '../_lib/hub-look';
import { HeroMonogram } from '@/app/_components/hero-monogram';
import { eventDateWords } from '@/lib/event-date-words';
import type { MonogramConfig } from '@/lib/monogram';
import type { MonogramMotionKey } from '@/lib/monogram-motion';
import type { EventRow } from '../_lib/types';
import { InvitationShell } from './invitation-shell';
import { eventWordsFor } from '../_lib/event-words';
import { privatePageLine } from '../_lib/private-page-line';

/**
 * Locked screen for landing-page-visibility='private' (CLAUDE.md 2026-05-22).
 *
 * Rendered when an unauthenticated visitor (or a signed-in visitor with no
 * host membership / no guest cookie for this event) opens the URL of a
 * private wedding. Polite — not severe. Monogram + couple name + date stay
 * visible so the visitor can confirm they have the right wedding and reach
 * out to the hosts if they should have access.
 */
export async function PrivateLanding({
  event,
  monogram,
  animatedMonogram,
  bespokeSvg,
  proWatermarkHidden,
  setnayanMark = null,
  waitingRequest = null,
  invited = false,
}: {
  event: EventRow;
  monogram: MonogramConfig;
  // The chosen Motion Library signature when the event owns the paid
  // ANIMATED_MONOGRAM upgrade, or false → static circle. See [slug]/page.tsx
  // resolution + lib/animated-monogram.ts + lib/monogram-motion.ts.
  animatedMonogram: MonogramMotionKey | false;
  // The applied Setnayan-AI bespoke mark (sanitized SVG) — wins over the
  // typographic circle when present. See [slug]/page.tsx resolution.
  bespokeSvg: string | null;
  /** Paid COUPLE_WEBSITE_PRO perk — drop the "Powered by Setnayan" footer
   *  watermark when the event owns the active upgrade. */
  proWatermarkHidden: boolean;
  /** 🏷 The event plan's Setnayan mark (Build 6 Lane L). Absent → read from `proWatermarkHidden`. */
  setnayanMark?: SetnayanMark | null;
  /** ⏳ This signed-in account already asked to join (`lib/waiting-request.server.ts`). Only THAT it waits is known here. */
  waitingRequest?: WaitingRequest;
  /** 💌 The hosts have this signed-in account on the list and its invitation is not opened yet (`invitationWaitsFor`). */
  invited?: boolean;
}) {
  // This screen is the FIRST thing anyone sees on a private event, and it told
  // a movie night it was a wedding: "This wedding's page is private · Only the
  // couple's guests…". Wedding → 'wedding'/'the couple', so a wedding reads
  // byte-identically; every other type finally names itself.
  const words = await eventWordsFor(event.event_type);
  /*
    ⚠ THE PRIVATE LANDING IS THEMED TOO, and that is deliberate rather than
    thorough. It is the FIRST thing anyone sees on a private event — an
    unthemed "this page is private" in front of a themed everything-else is the
    half-themed product that reads as a broken theme.

    🔒 The look itself — palette, art direction, Pro colours, the theme's
    attribute — is worn by `[slug]/layout.tsx`, which wraps this screen too.
    That is also the privacy argument for the layout: every part of the look
    it paints on the OTHER pages was already painted here, for anyone holding
    the link. The shell only needs the theme's name.
  */
  const hubLook = await resolveHubTheme(event);
  return (
    <InvitationShell
      hubTheme={hubLook.theme}
      hideWatermark={proWatermarkHidden}
      setnayanMark={setnayanMark}
      /* 🕊 "See you soon." is never said beside the name of the one who died. */
      closingDayOver={words.solemn}
    >
      <div className="space-y-8 text-center">
        <div className="flex justify-center">
          <HeroMonogram
            event={event}
            monogram={monogram}
            animatedMonogram={animatedMonogram}
            bespokeSvg={bespokeSvg}
          />
        </div>
        <div className="space-y-3">
          {/* 🔤 The couple's names — they wear the Names font where one was chosen (`data-hub-names`, globals.css). */}
          <h1 data-hub-names="" className="font-display text-4xl font-medium tracking-tight sm:text-5xl">
            {event.display_name}
          </h1>
          {event.event_date ? (
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink/70">
              {eventDateWords(event.event_date, event.event_date_precision)}
            </p>
          ) : null}
        </div>

        <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-ink/10 bg-cream/60 p-6 sm:p-8">
          <Lock
            aria-hidden
            className="mx-auto h-7 w-7 text-terracotta"
            strokeWidth={1.5}
          />
          {/* ✂ ONE TEXT NODE (owner walk 2026-11-27, MASTER-PLAN B9: "This event ’s page"). Written as
              "This [word]’s …" it was three text nodes, and a browser's own translate (Chrome offers it on a
              Filipino phone) or a chat app's reader spaces each node apart — a stray space before the apostrophe.
              One string has no seam to space. 🛡 `app/[slug]/the-private-page-line-is-one-string.test.ts`. */}
          <h2 className="font-serif text-2xl italic tracking-tight">{privatePageLine(words.eventWord)}</h2>
          <p className="text-sm text-ink/70">
            Only {words.theOrganizerPossessive} guests and moderators can view it.{' '}
            {invited
              ? 'The hosts have invited you.'
              : waitingRequest
              ? 'A request for you to join is waiting for the hosts to answer.'
              : `If you should have access, please ask ${words.solemn ? words.theOrganizer : 'your hosts'} to add you to the guest list.`}
          </p>
          {invited ? (
            <p className="text-sm">
              <Link href={`/join/${event.event_id}/connect`} prefetch={false} className="font-medium text-link underline-offset-2 hover:underline">
                Open your invitation
              </Link>
            </p>
          ) : null}
          {waitingRequest?.here && event.slug ? (
            <p className="text-sm">
              <Link href={`${publicEventPath(event.slug)}/request`} className="font-medium text-link underline-offset-2 hover:underline">
                See my request
              </Link>
            </p>
          ) : null}
        </div>

        <p className="text-xs text-ink/70">
          Already invited? Open the personal link {words.theOrganizer} sent you, or scan your
          invitation QR.
        </p>
        {/* A GUEST WHO ALREADY HAS AN ACCOUNT, ON A NEW PHONE (owner 2026-09-25).
            Their account's seat opens this page once they are signed in (the gate
            above admits a seat-holder), but nothing on this screen said so — it
            only asked for a link or a QR they may not have with them. */}
        {event.slug && !waitingRequest && !invited ? (
          <p className="text-sm text-ink/70">
            Kept this invitation in your Setnayan account?{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`${publicEventPath(event.slug)}`)}`}
              className="whitespace-nowrap font-medium text-link underline-offset-2 hover:underline"
            >
              Sign in
            </Link>
          </p>
        ) : null}
      </div>
    </InvitationShell>
  );
}
