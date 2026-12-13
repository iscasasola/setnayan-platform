/**
 * The claim page's presentational parts — no data, no session, no action.
 *
 * `SnapshotField` and `Perk` were private to `page.tsx` and are moved here
 * unchanged, so the page and `CoupleLinkDoor` draw the SAME field and the same
 * perk. `CoupleLinkDoor` is the door a supplier meets on a COUPLE'S OWN LINK.
 */
import { INVITE_PARTNERS_AT_ONCE } from '@/lib/supplier-invite';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, LogIn, Mail, Phone, Sparkles, Store, UserPlus } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button-class';
import { routes } from '@/lib/routes';
import { doorOpenShopHref } from '@/lib/door-map';
import { ownLinkWords, type StoredInviteStatus } from '@/lib/supplier-invite-status';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import { DoorShell } from '@/app/_components/door/door-shell';

/**
 * 👀 The couple's OWN link, opened by the couple (supplier growth walk, 13 Dec 2026) — whose link this is, where it
 * stands, and one way back (their suppliers, or Access requests once the supplier has joined). No data of its own:
 * the page passes the business name and the status, so the dev lab draws the same card on fixtures.
 */
export function OwnLinkDoor({
  businessName,
  status,
  backHref,
}: {
  businessName: string;
  status: StoredInviteStatus;
  backHref: string;
}) {
  const w = ownLinkWords(status, businessName);
  return (
    <DoorShell width="lg" eyebrow={w.eyebrow} title={w.title} sub={w.sub}>
      <div className="flex flex-wrap gap-3" data-claim-door="host-own-link" data-claim-own-status={status}>
        <ActionButton tone="brand" main icon={<ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.9} />} label={w.button} href={backHref} />
      </div>
    </DoorShell>
  );
}

/**
 * The door on a couple's own link (`vendor_invites.source = 'auto_share_link'`
 * — the link "Add your own" makes).
 *
 * WHO INVITED THEM, AND THE DATE (owner 2026-10-10, "3 yes" — supersedes the
 * 2026-05-19 identity-only lock for a couple's own link, for these two facts
 * only). The words are the emailed couple invite's own: the title this replaces
 * said the supplier had been "locked in", about a record the couple's page
 * calls "your record, not a booking".
 *
 * 🔒 STILL PRIVATE UNTIL THEY JOIN: the price, what is included and the payment
 * plan. They are NAMED here ("What they wrote … after you join"), never shown —
 * this component is not given them.
 */
export function CoupleLinkDoor({
  eyebrow,
  inviterName,
  categoryLabel,
  eventWord,
  datePhrase,
  businessName,
  contactPerson,
  contactPhone,
  signupUrl,
  signInUrl,
  decline,
}: {
  eyebrow: string;
  /** The inviters' first names. */
  inviterName: string;
  categoryLabel: string;
  eventWord: string;
  /** Null when the couple has not set a date — the sentence then ends at the event. */
  datePhrase: { preposition: 'on' | 'in'; label: string } | null;
  businessName: string;
  /** Who the couple said they talk to — the supplier's own name, as typed. */
  contactPerson: string | null;
  contactPhone: string | null;
  signupUrl: string;
  /**
   * For a supplier who ALREADY has a Setnayan account (2026-11-05): sign in,
   * then finalize. The door used to offer only "Claim & sign up", so an
   * existing supplier had to make a second account to claim the record.
   */
  signInUrl: string;
  /** The "I'm not this supplier" control — the page's own form. */
  decline: ReactNode;
}) {
  return (
    <DoorShell
      width="lg"
      eyebrow={eyebrow}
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
          {datePhrase ? (
            <>
              {' '}
              {datePhrase.preposition} <strong className="text-ink">{datePhrase.label}</strong>
            </>
          ) : null}
          .
        </>
      }
    >
      {/* THE CONTROLS (INTERACTION_RULES § 9 · the 2026-10-11 modern-app look):
          what is only READ sits on the page as rows with dividers between
          topics — no boxed "record" panel, no framed perks; the two presses are
          the one ActionButton (a link and the page's own decline form). */}
      <article className="space-y-6" data-claim-door="own-link">
        <section>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
            What they&rsquo;ve recorded
          </p>
          <dl className="mt-2 divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)]">
            <SnapshotField label="Business" value={businessName} bold />
            <SnapshotField label="Service" value={categoryLabel} />
            {contactPerson ? <SnapshotField label="Who they talk to" value={contactPerson} /> : null}
            {contactPhone ? (
              <SnapshotField
                label="Phone"
                value={contactPhone}
                icon={<Phone className="h-3.5 w-3.5" strokeWidth={1.75} />}
              />
            ) : null}
            {/* Named, not shown: what they wrote opens once the supplier has joined. */}
            <SnapshotField
              label="What they wrote"
              value="Price · what’s included · your payment plan — after you join"
            />
          </dl>
          <p className="mt-2 text-[13px] text-[color:var(--m-slate-2)]">
            Package &amp; payment details stay private until you finish signup.
          </p>
        </section>

        <section>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
            What you get
          </p>
          <ul className="mt-2 divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)] text-[15px] text-ink">
            <Perk>A free supplier page, found by your own link and QR</Perk>
            <Perk>Chat with {inviterName} in-app</Perk>
            <Perk>Calendar + payments + contracts tracking</Perk>
            <Perk>No upfront cost · no credit card required</Perk>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3">
          {/* A server component: the icon goes as a READY ELEMENT — a component
              function cannot cross into the client ActionButton (it crashed the
              page; caught in the lab walk 2026-10-12). */}
          <ActionButton
            tone="brand"
            main
            icon={<UserPlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
            label="Claim & sign up"
            href={signupUrl}
          />
          <ActionButton
            tone="brand"
            icon={<LogIn aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
            label="Sign in & claim"
            href={signInUrl}
          />
          {decline}
        </div>
        <p className="text-[13px] text-[color:var(--m-slate-2)]">
          Already on Setnayan? Sign in with your supplier account to claim it.
          Not the right supplier? Just ignore this page — we won&rsquo;t follow up.
        </p>
      </article>
    </DoorShell>
  );
}

/**
 * 🎁 THE DOOR ON SETNAYAN'S OWN INVITE (`vendor_invites.source = 'admin'`) — prototype
 * `supplier_personal_invite_2026-10-23.html` frame B1 (owner-approved 2026-10-23). The same shape as the couple's
 * door: eyebrow · title · what is recorded · what you get · one main button. A personal invite adds **Your offer**
 * — the plan and until when, the photos when the admin gave them, and the booking-fee line from the live rule —
 * as rows with dividers, nothing boxed. An invite with no offer draws no offer rows.
 */
export function TeamInviteDoor({
  businessName,
  categoryLabel,
  offer,
  commissionPerk,
  claimHref,
  claimLabel,
  existingHref = null,
  decline,
}: {
  businessName: string;
  /** "Caterer", or null when the admin set no category. */
  categoryLabel: string | null;
  /** The offer rows, or null for an invite that carries none. */
  offer: {
    /** e.g. { plan: 'Pro', until: '31 Jan 2027' } — null when no plan was given. */
    plan: { word: string; until: string } | null;
    /** 100 — the portfolio photos given (kept after the offer ends); null when the switch was off. */
    photos: number | null;
    /** The live free-booking sentence, short. */
    fee: string;
    /** "Nothing to pay, nothing renews by itself. On 1 Feb you choose: stay on Free, or keep Pro." */
    note: string | null;
  } | null;
  /** The live booking-fee perk (`supplierCommissionShort`) — the shipped perk list, unchanged. */
  commissionPerk: string;
  claimHref: string;
  /** "Claim & sign up", or "Sign in & claim" for an email that already runs a shop. */
  claimLabel: string;
  /**
   * 🔗 "I already have a shop" — sign in and fold this invite into the shop you run (`claim_ready_the_invited_shop`
   * keeps the real shop). Shown whenever the invite's email did not already find the shop: an invite made with no
   * email, or another address (owner GO 13 Dec 2026). null when the main button is already "Sign in & claim".
   */
  existingHref?: string | null;
  decline: ReactNode;
}) {
  return (
    <DoorShell
      width="lg"
      eyebrow="Your invite"
      title={
        <>
          Your shop is ready, <strong className="font-semibold">{businessName}</strong>.
        </>
      }
      sub={
        <>
          Set up for you by the Setnayan team
          {categoryLabel ? (
            <>
              {' '}as a <strong className="text-ink">{categoryLabel}</strong>
            </>
          ) : null}
          . Claim it to add your photos, services and prices.
        </>
      }
    >
      <article className="space-y-6" data-claim-door="team">
        {offer ? (
          <section data-claim-offer="">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Your offer</p>
            <dl className="mt-2 divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)]">
              {offer.plan ? (
                <div className="flex min-h-14 items-center justify-between gap-4 py-2" data-claim-offer-row="plan">
                  <dt className="shrink-0 text-[13px] text-[color:var(--m-slate-2)]">Plan</dt>
                  <dd className="min-w-0 text-right text-[15px] text-ink">
                    <strong className="font-semibold">{offer.plan.word}</strong> · free until {offer.plan.until}
                  </dd>
                </div>
              ) : null}
              {offer.photos ? (
                <div className="flex min-h-14 items-center justify-between gap-4 py-2" data-claim-offer-row="photos">
                  <dt className="shrink-0 text-[13px] text-[color:var(--m-slate-2)]">Portfolio photos</dt>
                  <dd className="min-w-0 text-right text-[15px] text-ink">
                    <strong className="font-semibold">{formatCount(offer.photos)}</strong> · yours to keep
                  </dd>
                </div>
              ) : null}
              <SnapshotField label="Booking fee" value={offer.fee} />
            </dl>
            {offer.note ? <p className="mt-2 text-[13px] text-[color:var(--m-slate-2)]">{offer.note}</p> : null}
          </section>
        ) : null}

        <section>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">What you get</p>
          <ul className="mt-2 divide-y divide-[color:var(--m-line)] border-y border-[color:var(--m-line)] text-[15px] text-ink">
            <Perk>A free supplier page, found by your own link and QR</Perk>
            <Perk>Chat with couples in-app</Perk>
            <Perk>Calendar + bookings dashboard</Perk>
            {/* A perk list is where half a promise hides best: short form, still BOTH halves. */}
            <Perk>{commissionPerk}</Perk>
            <Perk>No upfront cost · no credit card required</Perk>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3">
          <ActionButton
            tone="brand"
            main
            icon={<UserPlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
            label={claimLabel}
            href={claimHref}
          />
          {existingHref ? (
            <ActionButton
              tone="neutral"
              icon={<LogIn aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
              label="I already have a shop"
              href={existingHref}
            />
          ) : null}
          {decline}
        </div>
        <p className="text-[13px] text-[color:var(--m-slate-2)]">
          Not the right business? Just ignore this page — we won&rsquo;t follow up.
        </p>
      </article>
    </DoorShell>
  );
}

/**
 * 🤝 THE DOOR ON ANOTHER SUPPLIER'S INVITE LINK (`/i/<slug>`) — Invite a supplier v3 (owner 16 Nov 2026, specs
 * cb1affde frame 3 "Proposed · invited by a supplier"). The shipped claim door's shape and perks, with a supplier as
 * the inviter: eyebrow · title · one line · What you get · Create my free shop / I already have a Setnayan shop.
 * `existing` is the second button — a link to sign in, or (signed in with a shop) the page's own join form.
 */
export function SupplierInviteDoor({
  inviterName,
  category = null,
  createHref,
  existing,
  note,
}: {
  inviterName: string;
  /** PC7 — the inviter's main service, named ("Coordination"); null draws the name alone. */
  category?: string | null;
  createHref: string | null;
  existing: ReactNode;
  /** A plain line under the buttons (a refusal, "your own link", …). */
  note?: ReactNode;
}) {
  return (
    <DoorShell
      width="lg"
      eyebrow="Invited by a supplier"
      title={
        <>
          {/* PC7 (owner 19 Nov): "<shop> invited you" · "You'll show on their page as a trusted partner." */}
          <strong className="font-semibold">{inviterName}</strong> invited you
        </>
      }
      sub={<>You&rsquo;ll show on their page as a trusted partner.</>}
    >
      <article className="space-y-6" data-claim-door="supplier-invite">
        <section className="grid gap-1.5 rounded-2xl border border-ink/10 p-4" data-supplier-invite-card="">{/* no-card-ok: the owner-approved PC7 shop card (drawing 36jmQMWrANcgd2HxihAUw5, 19 Nov) */}
          <b className="text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">
            {inviterName}
            {category ? <span className="font-normal text-ink/60" data-supplier-invite-category=""> · {category}</span> : null}
          </b>
          <span className="text-sm text-ink/70">{INVITE_PARTNERS_AT_ONCE}</span>
          <span className="text-sm text-ink/70">Free. Tools for your own clients.</span>
        </section>

        {/* PC7: I already have a shop · Create my free shop — then Door B (the self-serve door, PB1 → PB6). */}
        <div className="flex flex-wrap items-center gap-3">
          {existing}
          {createHref ? (
            <ActionButton
              tone="brand"
              main
              icon={<UserPlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
              label="Create my free shop"
              href={createHref}
              className="ml-auto"
            />
          ) : null}
        </div>
        {note ? <p className="text-xs text-ink/55">{note}</p> : null}
      </article>
    </DoorShell>
  );
}

export function SnapshotField({
  label,
  value,
  icon,
  bold,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
  bold?: boolean;
}) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <dt className="shrink-0 text-[13px] text-[color:var(--m-slate-2)]">{label}</dt>
      <dd
        className={`inline-flex min-w-0 items-center gap-1.5 text-right text-[15px] text-ink ${
          bold ? 'font-semibold' : ''
        }`}
      >
        {icon}
        {value}
      </dd>
    </div>
  );
}

export function Perk({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <li className={`flex min-h-11 items-center gap-2 py-2 ${className}`}>
      <Sparkles aria-hidden className="h-4 w-4 flex-shrink-0 text-sn-accent" strokeWidth={1.75} />
      <span>{children}</span>
    </li>
  );
}

/**
 * The four terminal states (already claimed · expired · revoked · not found).
 *
 * Ported onto the shared <DoorShell> in `dead_end` tone (2026-08-17) so a
 * supplier who reaches the end of this link meets the same screen a guest meets
 * at the end of theirs. DoorShell renders the page frame itself, which is why
 * the local wrapper this file used to declare is gone rather than wrapped
 * around it — two nested page frames is what that would have produced.
 */
export function TerminalCard({
  eyebrow,
  title,
  body,
  help = false,
  signIn = false,
  openShop = false,
}: {
  eyebrow: string;
  title: string;
  body: string;
  /** 🪪 A dead end that asks the person to reach us carries the one door to do it (final check A5-G1-11). */
  help?: boolean;
  /** 🔑 A used link: the supplier who joined with it signs in (their console), never stuck on "already claimed". */
  signIn?: boolean;
  /**
   * 🏪 A closed link is not the end of the supplier's way in (supplier growth walk, 13 Dec 2026): the plain door to
   * open a free shop on their own. It joins them to no event — only a fresh link from the couple does that.
   */
  openShop?: boolean;
}) {
  return (
    <DoorShell tone="dead_end" eyebrow={eyebrow} title={title} sub={body} width="lg">
      {signIn || openShop || help ? (
        <div className="flex flex-wrap gap-3" data-claim-dead-end-doors="">
          {signIn ? (
            <Link href={`${routes.login()}?next=${encodeURIComponent(routes.vendorDashboard.index())}&as=vendor`} className={actionButtonClass('brand', { main: true })} data-tone="brand" data-main="">
              <LogIn aria-hidden className="h-4 w-4" strokeWidth={1.9} />
              Sign in
            </Link>
          ) : null}
          {openShop ? (
            <Link href={doorOpenShopHref('supplier')} className={actionButtonClass('brand', { main: true })} data-tone="brand" data-main="">
              <Store aria-hidden className="h-4 w-4" strokeWidth={1.9} />
              Open my free shop
            </Link>
          ) : null}
          {help ? (
            <Link
              href={`${routes.help.index()}?for=shop#contact`}
              className={signIn ? actionButtonClass('neutral') : actionButtonClass('brand', { main: true })}
              data-tone={signIn ? 'neutral' : 'brand'}
              {...(signIn ? {} : { 'data-main': '' })}
            >
              <Mail aria-hidden className="h-4 w-4" strokeWidth={1.9} />
              Message us
            </Link>
          ) : null}
        </div>
      ) : null}
    </DoorShell>
  );
}
