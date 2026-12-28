import { eventDateWords, onEventDate } from '@/lib/event-date-words';
import { notFound, redirect } from 'next/navigation';
import { LogIn, Mail, Phone, UserPlus, X } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { getBookingFeeSchedule } from '@/lib/booking-fee-settings.server';
import { fetchClaimLandingByToken, isCoupleMadeInvite, readInviteOffer } from '@/lib/vendor-invites';
import { doorOffer, offerFromInvite } from '@/lib/personal-invite-offer';
import { declineVendorInviteByToken } from '@/lib/vendor-invite-actions';
import { VENDOR_CATEGORY_LABEL, displayServiceLabel, type VendorCategory } from '@/lib/vendors';
import Link from 'next/link';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import { DoorShell } from '@/app/_components/door/door-shell';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { supplierCommissionShort } from '@/lib/commission-promise';
import { claimDatePhrase } from '@/lib/claim-invite-words';
import { claimDoorHref } from '@/lib/claim-door';
import { routes } from '@/lib/routes';
import { getCurrentUser } from '@/lib/auth';
import { TerminalCard, CoupleLinkDoor, OwnLinkDoor, Perk, SnapshotField, TeamInviteDoor } from './_components/claim-parts';

export const metadata = {
  title: 'Claim your Setnayan profile',
  // Don't index claim pages — they're per-recipient.
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ token: string }> };

/** 'family' → 'Family'. Only the first letter, matching the guest tree. */
const capitalise = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

export default async function VendorClaimPage({ params }: Props) {
  const { token } = await params;
  const admin = createAdminClient();
  // The viewer, when signed in: the couple checking their own link is told so (and stamps no "opened"), and the
  // supplier who already joined from it is sent on to their console instead of a dead end.
  const viewer = await getCurrentUser();
  const data = await fetchClaimLandingByToken(admin, token, { viewerUserId: viewer?.id ?? null });
  // The LIVE booking-fee schedule for the perk below (audit 2026-10-12, item 5).
  const feeSchedule = await getBookingFeeSchedule(admin);
  if (!data) notFound();

  const { invite, parentVendor, event, existingVendor } = data;
  // Couple-source invites carry a category + event date; admin-source rows
  // don't. We fall back to the invite snapshot for both fields so the
  // claim surface still renders meaningful identity for either source.
  const categoryLabel = parentVendor
    ? (VENDOR_CATEGORY_LABEL[parentVendor.category as VendorCategory] ?? parentVendor.category)
    : (invite.service_category ?? 'Supplier');
  // THE SUPPLIER'S OWN DOOR, OPENED SIGNED OUT FROM AN EMAILED LINK — and it
  // said "They're planning their wedding on 3 September 2026" on every event
  // type. A funeral home invited by a family arranging a wake read that
  // sentence about the funeral it had just been booked for.
  //
  // ⚠ The invite carries `event_id`, so the type was always resolvable; nothing
  // was ever asked. `eventWordsForEvent` reads through the SERVICE-ROLE
  // resolver, which matters here because this page is reached with no session
  // and `public.events` admits no `anon` SELECT — the session-scoped read this
  // resolver used to make answered "wedding" for exactly this kind of visitor
  // (PR #4897). React-`cache()`d, so the four sentences below cost one read.
  //
  // 🔒 A WEDDING READS BYTE-IDENTICALLY (`eventWord` is 'wedding'). An
  // ADMIN-SOURCE invite carries no event at all, and now says "event" where it
  // used to assert a wedding it had no evidence for — the honest direction.
  const words = event ? await eventWordsForEvent(event.event_id) : null;
  const eventWord = words?.eventWord ?? 'event';
  // The eyebrow names WHO sent the invite. `hostNoun` is 'couple' for a wedding
  // (so "Couple invite" is unchanged), 'family' for a funeral, and 'host' for
  // the types whose organiser noun is the honoree — never the honoree itself,
  // which is why it reads `host` and not `organizer`.
  const inviterEyebrow = `${capitalise(words?.host ?? 'host')} invite`;
  const eventDateLabel = eventDateWords(event?.event_date, event?.event_date_precision, 'en-PH');
  const inviterName = event?.couple_display_name ?? 'Setnayan';
  // The date as the couple's own page states it — a day when they have set
  // one, a month or a year when that is all they have decided (owner
  // 2026-10-10: a couple's own link shows who invited the supplier and the date).
  const datePhrase = claimDatePhrase(event?.event_date, event?.event_date_precision);

  // ------------------------------------------------------------------
  // Terminal-state surfaces (status !== 'pending')
  // ------------------------------------------------------------------
  // ------------------------------------------------------------------
  // 👀 THE HOST'S OWN LINK (supplier growth walk, 13 Dec 2026). The couple who made the link — or a couple member of
  // its event — opening it meets neither the supplier's door (nothing on it is theirs to press) nor a dead end: one
  // card that says whose link this is, where it stands, and the way back to their suppliers.
  // ------------------------------------------------------------------
  if (data.viewerIsHost && isCoupleMadeInvite(invite.source) && event) {
    return (
      <OwnLinkDoor
        businessName={parentVendor?.vendor_name ?? invite.business_name}
        status={invite.status}
        backHref={invite.status === 'claimed' ? routes.dashboard.accessRequests(event.event_id) : routes.dashboard.vendors.myList(event.event_id)}
      />
    );
  }

  if (invite.status === 'claimed') {
    // The supplier who joined with it, tapping the link again from their chat, goes on to their console.
    if (viewer && invite.claimed_by_user_id === viewer.id) redirect(routes.vendorDashboard.index());
    return (
      <TerminalCard
        eyebrow="Already claimed"
        title="This invite has already been claimed."
        body="Joined with it already? Sign in to your supplier account. If this wasn't you, tell us and we'll look into it."
        help
        signIn
      />
    );
  }
  if (invite.status === 'expired') {
    return (
      <TerminalCard
        eyebrow="Expired"
        title="This invite link has expired."
        body={`Ask ${inviterName} to send you a new one. You can still open your free shop now.`}
        openShop
      />
    );
  }
  if (invite.status === 'revoked') {
    return (
      <TerminalCard
        eyebrow="No longer active"
        title="This invite is no longer active."
        body="If you think this is a mistake, tell us and we'll look into it."
        help
      />
    );
  }
  if (invite.status === 'declined') {
    return (
      <TerminalCard
        eyebrow="Declined"
        title="This invite was previously declined."
        body={`If you'd like to reconsider, please ask ${inviterName} to send a new invite. You can still open your free shop now.`}
        openShop
      />
    );
  }

  // ------------------------------------------------------------------
  // Auto-share-link branch (2026-05-22) — host locked a manual vendor.
  // Same shape as couple-source for everything except prefill_email
  // (no email captured at invite-create time — vendor enters their
  // own email at signup).
  // ------------------------------------------------------------------
  if (invite.source === 'auto_share_link') {
    const finalizeUrl = `/vendor/claim/${invite.claim_token}/finalize`;
    // 🔗 The claim door, pre-filled (A6) — never the bare /signup?as=vendor.
    const signupUrl = claimDoorHref(invite.claim_token);
    // A supplier who already has an account signs in instead (finalize refuses
    // a couple's account, so the link is never spent on the wrong one).
    const signInUrl = `/login?next=${encodeURIComponent(finalizeUrl)}&as=vendor`;
    // WHO INVITED THEM, AND THE DATE (owner 2026-10-10) — drawn by
    // `CoupleLinkDoor`, which holds no data of its own so the dev lab can show
    // the same door on fixtures.
    return (
      <CoupleLinkDoor
        eyebrow={inviterEyebrow}
        inviterName={inviterName}
        categoryLabel={categoryLabel}
        eventWord={eventWord}
        datePhrase={datePhrase}
        businessName={parentVendor?.vendor_name ?? invite.business_name}
        contactPerson={parentVendor?.contact_person ?? null}
        contactPhone={parentVendor?.contact_phone ?? null}
        signupUrl={signupUrl}
        signInUrl={signInUrl}
        decline={<DeclineForm token={invite.claim_token} />}
      />
    );
  }

  // ------------------------------------------------------------------
  // Admin-source branch (2026-05-21) — Setnayan team pre-created the
  // account. No couple, no event, no event_vendors row to link. Simpler
  // surface: "the Setnayan team set up a profile for you, claim it".
  // ------------------------------------------------------------------
  if (invite.source === 'admin') {
    const finalizeUrl = `/vendor/claim/${invite.claim_token}/finalize`;
    // 🔗 The claim door, pre-filled (owner 7 Nov: "yes" — Setnayan's personal invite moves to the door too). The door
    // reads the staged shop + the offer itself (`readClaimDoor`), pre-fills the account slide's email from the
    // invite, and its finish makes the same `claim_ready_the_invited_shop` call finalize makes — so the offer is kept.
    const signupUrl = claimDoorHref(invite.claim_token);
    // An email that already runs a shop signs in and claims through finalize, which folds the staged shop into theirs.
    const signInUrl = `/login?next=${encodeURIComponent(finalizeUrl)}`;
    // 🎁 THE PERSONAL INVITE (owner 2026-10-23, prototype frame B1): the admin's door with **Your offer**. Read on
    // its own (`readInviteOffer`) so a database without the columns still draws the door, just without the rows.
    const stored = await readInviteOffer(admin, invite.invite_id);
    const offer = stored ? doorOffer(offerFromInvite(stored)) : null;
    return (
      <TeamInviteDoor
        businessName={invite.business_name}
        categoryLabel={invite.service_category ? displayServiceLabel(invite.service_category) : null}
        offer={offer}
        commissionPerk={supplierCommissionShort(feeSchedule)}
        claimHref={existingVendor ? signInUrl : signupUrl}
        claimLabel={existingVendor ? 'Sign in & claim' : 'Claim & sign up'}
        existingHref={existingVendor ? null : signInUrl}
        decline={<DeclineForm token={invite.claim_token} />}
      />
    );
  }

  // ------------------------------------------------------------------
  // Already-on-Setnayan branch — email matches an existing vendor account.
  // (Couple-source only; admin-source already returned above.)
  // ------------------------------------------------------------------
  if (existingVendor) {
    const finalizeUrl = `/vendor/claim/${invite.claim_token}/finalize`;
    const signInUrl = `/login?next=${encodeURIComponent(finalizeUrl)}`;
    return (
      <DoorShell
        width="lg"
        eyebrow="Already a supplier"
        title={
          <>
            You&rsquo;re already on Setnayan as{' '}
            <strong className="font-semibold">{existingVendor.business_name}</strong>.
          </>
        }
        sub={
          <>
            <strong className="text-ink">{inviterName}</strong> wants to connect their{' '}
            {eventWord} {eventDateLabel ? `(${eventDateLabel}) ` : ''}to your existing profile.
          </>
        }
      >
        <article className="space-y-6">
          {/* The reassurance that used to be carried by a green eyebrow now
              lives here, where it can be a whole sentence instead of two
              words — and the eyebrow stays the one doorway colour. */}
          <div className="rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] p-4 text-[14px] text-ink">
            <p className="leading-relaxed">
              Once connected, it shows in Clients as an Inquiry and chat opens.{' '}
              <strong>No duplicate profile created.</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href={signInUrl} className={actionButtonClass('brand', { main: true })} data-tone="brand" data-main="">
              <LogIn aria-hidden className="h-4 w-4" strokeWidth={1.9} />
              <span className="lbl">Sign in &amp; connect</span>
            </Link>
            <DeclineForm token={invite.claim_token} />
          </div>
        </article>
      </DoorShell>
    );
  }

  // ------------------------------------------------------------------
  // Default branch — fresh signup path (couple source).
  // ------------------------------------------------------------------
  // 🔗 The claim door, pre-filled (A6) — never the bare /signup?as=vendor; the account's email comes from signing in.
  const signupUrl = claimDoorHref(invite.claim_token);

  return (
    <DoorShell
      width="lg"
      eyebrow={inviterEyebrow}
      title={
        <>
          <strong className="font-semibold">{inviterName}</strong> invited you to claim your
          free Setnayan profile.
        </>
      }
      sub={
        <>
          They&rsquo;ve added you as their{' '}
          <strong className="text-ink">{categoryLabel}</strong> for their {eventWord}
          {eventDateLabel ? (
            <>
              {' '}
              {onEventDate(event?.event_date, event?.event_date_precision, 'en-PH').slice(0, 2)} <strong className="text-ink">{eventDateLabel}</strong>
            </>
          ) : null}
          .
        </>
      }
    >
      <article className="space-y-6">

        {/* Identity snapshot — IDENTITY ONLY per the 2026-05-19 privacy lock.
            No package, inclusions, milestones, or meetings. Vendor sees those
            the moment they finish signup. */}
        <section>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
            What they&rsquo;ve recorded
          </p>
          <dl className="mt-2 divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)]">
            <SnapshotField
              label="Business"
              value={parentVendor?.vendor_name ?? invite.business_name}
              bold
            />
            <SnapshotField label="Service" value={categoryLabel} />
            {parentVendor?.contact_email ? (
              <SnapshotField
                label="Email"
                value={parentVendor.contact_email}
                icon={<Mail className="h-3.5 w-3.5" strokeWidth={1.75} />}
              />
            ) : null}
            {parentVendor?.contact_phone ? (
              <SnapshotField
                label="Phone"
                value={parentVendor.contact_phone}
                icon={<Phone className="h-3.5 w-3.5" strokeWidth={1.75} />}
              />
            ) : null}
          </dl>
          <p className="mt-2 text-[13px] text-[color:var(--m-slate-2)]">
            Package &amp; payment details stay private until you finish signup.
          </p>
        </section>

        {/* Why-claim strip — vendor-value pitch. */}
        <section className="space-y-2">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
            What you get
          </p>
          <ul className="divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)] text-[15px] text-ink">
            <Perk>A free supplier page, found by your own link and QR</Perk>
            <Perk>Chat with {inviterName} in-app</Perk>
            <Perk>Payment + contract tracking pre-filled</Perk>
            <Perk>No upfront cost · no credit card required</Perk>
          </ul>
        </section>

        {/* CTAs */}
        <div className="flex flex-wrap gap-3">
          <Link href={signupUrl} className={actionButtonClass('brand', { main: true })} data-tone="brand" data-main="">
            <UserPlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />
            <span className="lbl">Claim &amp; sign up</span>
          </Link>
          <DeclineForm token={invite.claim_token} />
        </div>
        <p className="text-[13px] text-[color:var(--m-slate-2)]">
          Not the right supplier? Just ignore this page — we won&rsquo;t follow up.
        </p>
      </article>
    </DoorShell>
  );
}

// ============================================================================
// Sub-components
// ============================================================================

function DeclineForm({ token }: { token: string }) {
  return (
    <form action={declineVendorInviteByToken}>
      <input type="hidden" name="claim_token" value={token} />
      {/* The one ActionButton, as this form's submit. The icon is a READY ELEMENT:
          this is a server component, and a component function cannot cross into
          the client button. */}
      <ActionButton
        tone="neutral"
        type="submit"
        icon={<X aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
        label="I’m not this supplier"
      />
    </form>
  );
}
