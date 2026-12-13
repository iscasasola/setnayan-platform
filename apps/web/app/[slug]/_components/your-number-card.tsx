import { readGuestReviewAsks, type GuestReviewAsk } from '@/lib/supplier-scan.server';
import { readGuestClaimStubs } from '@/lib/guest-claim-stubs.server';
import { GUEST_STUBS_ROUTE, STUB_YOUR_STUBS_ID, type ClaimStub } from '@/lib/claim-stubs';
import { passRouteForEvent } from '@/lib/pass-card';
import { SIMULATED_GUEST_ID } from '@/lib/simulated-guest-preview';
import { ScanReviewAsk } from './scan-review-ask';
import { ClaimStubList } from './claim-stub-list';
import { SeatReloadButton } from './seat-reload-button';

/**
 * 🎟 THE GUEST'S CLAIM STUBS on their own Event Hub (approved drawing `qr_ticket_and_event_day_2026-12-07_fable.html`,
 * frame B; owner "OK all", 7 Dec 2026). It grew from "Your number #0042" (`supplier_scan_2026-10-03_fable.html`,
 * frame E): every booked service with its scanner on is a stub — "To claim" before the booth, then the SAME number
 * the supplier's scanner showed (DECISION_LOG 2026-09-25 "EVERY SUPPLIER SCAN GETS A SHARED SEQUENCE NUMBER").
 *
 * Draws nothing when the event has no stub to give, in the Maker's canvas, and for the sample guest. A read that
 * failed says so with Try again — never an empty list, which would read as "nothing to claim". The guest is the one
 * the page already resolved from their pass — this never takes an id from the browser.
 *
 * 🎫 Since 8 Dec each stub is a ticket (`claim-stub-ticket.tsx`; drawing `claim_stub_tickets_2026-12-08_fable.html`)
 * and the failed read is a dashed ghost ticket with the same words. The read is the page's one read (`cache()`d), so
 * the strip on the guest's own ticket and this list share it. On the event day (`dayOf`) the open page asks again,
 * so a stub tears while the guest looks (owner answer 2).
 */
export async function YourNumberCard({
  eventId,
  guestId,
  venueTz,
  preview = false,
  dayOf = false,
  showHref = null,
  eventLine = null,
  className = '',
}: {
  eventId: string;
  guestId: string;
  /** The venue's time zone (`eventTimezoneFromCoords`): claim times and a timed stub's end are on its clock. */
  venueTz: string;
  /** The Maker's canvas (`isEditorCanvas`). */
  preview?: boolean;
  /** 🎞 The event day (the page's `event` stage): the open page asks again, so a stub tears while the guest looks. */
  dayOf?: boolean;
  /** The opened stub's "Show my QR" — the door the Live ticket already has. */
  showHref?: string | null;
  /** The event's own line on the opened stub ("Ana & Miguel"; "· Today" is added on the event day, as drawn). */
  eventLine?: string | null;
  className?: string;
}) {
  if (preview || guestId === SIMULATED_GUEST_ID) return null;
  const [stubs, asks] = await Promise.all([readGuestClaimStubs(eventId, guestId, venueTz), readGuestReviewAsks(eventId, guestId)]);
  if (stubs && stubs.length === 0 && !asks?.length) return null;
  return (
    <YourNumberCardView
      stubs={stubs}
      asks={asks ?? []}
      eventId={eventId}
      nowMs={Date.now()}
      askUrl={dayOf ? passRouteForEvent(GUEST_STUBS_ROUTE, eventId) : null}
      showHref={showHref}
      eventLine={eventLine && dayOf ? `${eventLine} · Today` : eventLine}
      className={className}
    />
  );
}

/** The stubs as drawn, from what was already read (the dev lab draws them from fixtures). */
export function YourNumberCardView({
  stubs,
  asks = [],
  eventId = '',
  nowMs,
  askUrl = null,
  showHref = null,
  eventLine = null,
  className = '',
}: {
  /** null = the read failed. */
  stubs: ClaimStub[] | null;
  /** ⭐ Slice 5 — the shops this guest received from and has not reviewed or skipped yet: "How was the Photo booth?". */
  asks?: GuestReviewAsk[];
  eventId?: string;
  nowMs: number;
  /** 🎞 The event day only: where the open page asks again (null: it does not). */
  askUrl?: string | null;
  showHref?: string | null;
  eventLine?: string | null;
  className?: string;
}) {
  return (
    <div className={className} data-your-number="">
      {stubs === null ? (
        <section id={STUB_YOUR_STUBS_ID} aria-label="Your stubs" className="st-book scroll-mt-6" data-claim-stubs="unread">
          <h2 className="pb-2 text-sn-xs font-bold uppercase tracking-[0.14em] text-ink/65">Your stubs</h2>
          {/* The failed read: a dashed ghost ticket with the words and Try again — never an empty list. */}
          <div className="st-ghost">
            <div className="st-tk-body">
              <p role="status" className="text-sn-md text-ink/65">
                Couldn&rsquo;t read your stubs. Your QR still works at every booth.
              </p>
              <SeatReloadButton label="Try again" />
            </div>
            <div aria-hidden className="st-tk-end" />
          </div>
        </section>
      ) : stubs.length > 0 ? (
        <ClaimStubList stubs={stubs} nowMs={nowMs} askUrl={askUrl} showHref={showHref} eventLine={eventLine} />
      ) : null}
      {asks.length > 0 ? (
        <div className="mt-6 space-y-6">
          {asks.map((a) => (
            <ScanReviewAsk key={a.vendorProfileId} eventId={eventId} vendorProfileId={a.vendorProfileId} service={a.service} shop={a.shop} names={a.names} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
