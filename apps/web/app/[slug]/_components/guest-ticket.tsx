import type { ComponentProps, ReactNode } from 'react';
import { PASS_ANCHOR } from '@/lib/arrival-action';
import { LANDING_WORDS } from '@/lib/guest-landing';
import { PASS_CARD_ROUTE, PASS_CARD_WORDS, passCardLine, type PassCardEligibility } from '@/lib/pass-card';
import { REQUEST_WORDS } from '@/lib/request-key';
import type { AppleWalletLink } from '@/lib/wallet-pass';
import { AppleWalletButton } from './apple-wallet-button';
import { CalendarKeep } from './calendar-keep';
import { GuestCodeKeepers } from './guest-code-keepers';
import { TicketPicture } from './ticket-picture';
import { StubStrip } from './claim-stub-ticket';
import type { TicketStubStrip } from './arrival-action';

/**
 * THE GUEST'S DIGITAL TICKET, ON ME.
 *
 * Owner, verbatim 2026-09-30, pointing at the Event Hub's pass section
 * (`#site-pass`: a GUEST / ARRIVE grid over a round QR): *"i thought this will
 * be the digital ticket"* — and the same day: the ticket belongs on the
 * guest's **Me** page only, not on Home/Details. So Home has no pass any more
 * (site-body.tsx) and this is the one place a guest sees their ticket.
 *
 * 🔑 ONE SOURCE. The card is `/api/guest/pass-card` — the 1080 × 1440 PNG
 * the ticket renderer draws (lib/pass-card-render.ts, the couple's chosen
 * look, Classic by default) and "Save my ticket" downloads. Shown at 300 CSS
 * px it is 3.6 device pixels per CSS pixel, so its QR is scannable off the
 * screen (decode-tested at that size in `the-hub-shows-the-ticket.test.ts`).
 * No table on it (owner 2026-09-30: "no seat plan on the digital ticket for
 * the moment") — the route decides that, not this file.
 *
 * STATES — `passCardEligibility`, reused, never re-decided:
 *   pass       → the ticket, "Save my ticket", "Show this at the door."
 *                …unless `replyHref` is set (a reply still owed): then the one
 *                "Reply to the invitation" button, and the ticket after a Yes.
 *   awaiting   → the SAME route draws the "Request pending" ticket for this
 *                guest's own session (`decidePassCardAccess` → `pending`),
 *                with the prototype's own line (REQUEST_WORDS.sentUnlocks).
 *   cannotCome → no ticket: the one declined line.
 *   none       → nothing here (Me then offers "My QR", as it always did).
 *
 * ⚓ IT CARRIES `PASS_ANCHOR`, so the day-of "Show your ticket" action still
 * lands on it, and `GuestHubBar` still sees a ticket on the page and hides
 * its duplicate "My QR" button. One mount, one id.
 */
export function GuestTicket({
  state,
  name,
  invitationUrl,
  src = PASS_CARD_ROUTE,
  qrSrc = '/api/guest/qr',
  fallbackCode = true,
  replyHref = null,
  mark = null,
  appleWallet = null,
  calendar = null,
  keep = null,
  stubs = null,
  replyChangeable = true,
  dayOver = false,
}: {
  /** 🕯 The Day has closed (06:00 the morning after the last day, at the venue). "Show this at the door." is an errand
   *  for a day still ahead — not drawn after it (guest walk round 2, 20 Dec 2026; the landing's G4, on Me). The ticket
   *  itself stays: it is the guest's keepsake. */
  dayOver?: boolean;
  /** 🚫 Can the reply be changed right now? False (not open yet, or closed): a "can't come" ticket says so plainly and
   *  promises no update (F6). Default true — the shipped line. */
  replyChangeable?: boolean;
  state: PassCardEligibility;
  name: string;
  invitationUrl: string;
  /** 🔑 A4-B11: the bare code's route — the Hub passes one naming its event (`passRouteForEvent`). */
  qrSrc?: string;
  /**
   * Draw the bare code when the ticket picture fails (default). False draws none: the sample hub has no guest cookie,
   * so that route could never answer and "still works at the door" was untrue there (final check A1-016).
   */
  fallbackCode?: boolean;
  /**
   * ✉ REPLY FIRST (`meLeadsWithReply`, lib/arrival-action.ts): set for a guest
   * who has not replied yet. Me then leads with the one reply button — the
   * page's own reply sheet — and the ticket appears after a Yes, as the
   * invitation promised ("your ticket is ready once you do"). The section keeps
   * `PASS_ANCHOR`, so no second door to the code ("My QR") opens beside it.
   */
  replyHref?: string | null;
  /**
   * 🧱 The pass's own look (`lib/block-looks.ts`): the block's hidden mark, handed in by the page, put right BEFORE
   * the ticket's root — and only when a TICKET is drawn (the reply button and the cannot-come line are not a pass).
   * Null for every guest whose event keeps no look for the pass: their page is the same bytes as before.
   */
  mark?: ReactNode;
  /**
   * 👁 SEE AS (PR-10): the Maker's sample guest has no session for the guest
   * ticket route, so its picture is the host's own ticket preview
   * (`sampleTicketSrc`, lib/simulated-guest-preview.ts). Every real guest: the default.
   */
  src?: string;
  /**
   * 🍎 "Add to Apple Wallet" (lib/wallet-pass.ts `appleWalletLink`) — drawn only
   * beside a REAL ticket (`pass`), never on the pending one, the reply button or
   * the declined line. Null for every guest the page did not offer it to.
   */
  appleWallet?: AppleWalletLink | null;
  /** 📅 The day for their calendar (`guestCalendarFile`), beside a REAL ticket (`pass`) only. */
  calendar?: ComponentProps<typeof CalendarKeep>['file'];
  /**
   * 🪪 KEEP IT ON EVERY PHONE — the save offer (`MeKeepInvitation`), drawn DIRECTLY UNDER Save · Wallet, as one group
   * with the ticket's other keep actions (owner 2026-10-25, verbatim: "but we are supposed to have that with the
   * save to wallet, correct?"). Only under a REAL ticket (`pass`); the page draws it elsewhere when there is none.
   */
  keep?: ReactNode;
  /**
   * 🎟 THE STUBS' STRIP (owner 2026-12-08, tickets drawing frame E): hangs under the ticket picture — a REAL ticket
   * (`pass`) only. The picture itself is untouched: it is still the one PNG "Save my ticket" downloads, and the Apple
   * Wallet pass does not carry the stubs either (owner answer 4). Null: no stubs, the ticket as it is today.
   */
  stubs?: TicketStubStrip | null;
}) {
  if (state === 'none') return null;
  if (state === 'pass' && replyHref) {
    return (
      <section id={PASS_ANCHOR} data-guest-ticket="reply-first" className="scroll-mt-6">
        <a href={replyHref} data-me-reply="" className="button-primary flex w-full">
          {LANDING_WORDS.reply}
        </a>
        {keep ? <div data-ticket-keep="" className="mt-8 text-left">{keep}</div> : null}
      </section>
    );
  }
  if (state === 'cannotCome') {
    return (
      <section id={PASS_ANCHOR} data-guest-ticket="cannotCome" className="scroll-mt-6 text-center">
        <p className="text-sm text-ink/70">{passCardLine(state, replyChangeable)}</p>
      </section>
    );
  }
  const pending = state === 'awaiting';
  return (
    <>
    {mark}
    <section
      id={PASS_ANCHOR}
      data-motion="pass"
      data-guest-ticket={state}
      aria-label={`Your ${PASS_CARD_WORDS.digitalTicket}`}
      className="scroll-mt-6 text-center"
    >
      <TicketPicture
        src={src}
        alt={`${name}’s ${PASS_CARD_WORDS.digitalTicket}`}
        fallback={
          <div data-ticket-fallback="" className="mx-auto w-[min(300px,100%)]">
            {pending || !fallbackCode ? null : (
              // The bare code, from the route that needs no drawing — the door
              // still works when the picture could not be made.
              // eslint-disable-next-line @next/next/no-img-element -- cookie-authenticated PNG
              <img
                src={qrSrc}
                alt={`QR code for ${name}`}
                width={224}
                height={224}
                className="mx-auto h-56 w-56 rounded-xl bg-white p-3"
              />
            )}
            <p role="alert" className="mt-2 text-xs text-ink/70">
              {/* 🕯 After the day there is no door: the code stays, the promise does not (round 3, 20 Dec 2026). */}
              {pending || !fallbackCode || dayOver
                ? `We couldn’t draw your ${PASS_CARD_WORDS.noun} just now.`
                : `We couldn’t draw your ${PASS_CARD_WORDS.noun} just now — this code still works at the door.`}
            </p>
          </div>
        }
      />
      {state === 'pass' && stubs ? (
        <div className="st-vt">
          <StubStrip strip={stubs.strip} href={stubs.href} alone />
        </div>
      ) : null}
      {pending || !dayOver ? (
        <p className="mx-auto mt-3 max-w-prose text-sm text-ink/70">
          {pending ? REQUEST_WORDS.sentUnlocks : 'Show this at the door.'}
        </p>
      ) : null}
      <GuestCodeKeepers invitationUrl={invitationUrl} className="mt-3" passCardHref={src} qrHref={qrSrc} />
      {/* 🍎 Under Save · Copy link, sized to its words and centred — a second control, never wider than the row above. */}
      {state === 'pass' ? <AppleWalletButton link={appleWallet} className="mx-auto mt-2 w-fit" /> : null}
      {state === 'pass' && calendar ? <CalendarKeep file={calendar} /> : null}
      {state === 'pass' && keep ? <div data-ticket-keep="" className="mt-8 text-left">{keep}</div> : null}
    </section>
    </>
  );
}
