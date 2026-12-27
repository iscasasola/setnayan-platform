import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { readWhole } from '@/lib/read-whole';
import { InvitationsAreSentBy } from '@/app/dashboard/[eventId]/_components/invitations-are-sent-by';
import { maySendInvitations } from '@/lib/host-gate';
import { partIsClosed } from '@/lib/part-closed.server';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import Link from 'next/link';
import { logQueryError } from '@/lib/supabase/error-detect';
import { notFound, redirect } from 'next/navigation';
import { ExternalLink, UserPlus } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button-class';
import { routes } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { plusOneOfWords, plusOneSeatIndexes } from '@/lib/plus-one-of';
import { readGuestCodes } from '@/lib/guest-codes.server';
import { fetchGuestsByEventMeasured, guestDisplayName, guestNameAsGiven, guestRoleLabel, RSVP_LABELS } from '@/lib/guests';
import { loadRoleNames } from '@/lib/role-names.server';
import { buildInvitationUrl, renderInvitationQrSvg } from '@/lib/qr';
import { QR_LOOK_COLUMNS, resolveEventQrLook } from '@/lib/qr-look.server';
import { publicEventUrl, resolveEventOwnerSlug } from '@/lib/public-event-url';
import { deriveMonogram, resolveMonogram } from '@/lib/monogram';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockNow } from '@/lib/event-clock.server';
import { SLUG_CONFLICT_MESSAGE } from '@/lib/slug-availability';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  markGuestInvitationSent,
  reissueGuestToken,
  updateEventSlug,
  updateMonogram,
} from './actions';
import { GuestInviteModal } from './_components/guest-invite-modal';
import { buildGuestInviteMessage } from '@/lib/guest-invite-message';
import { loadInviteSetup } from '../guests/_components/invite-message-setup';
import { SlugField } from './_components/slug-field';
import { ReissueQrButton } from './_components/reissue-qr-button';
import { PageMasthead } from '@/app/_components/page-masthead';
import { QrActions } from '@/app/_components/qr-actions';
import { qrFileName } from '@/lib/qr-download';
import { TagListDownload } from '@/app/_components/tag-list-download';
import { invitationReach, unreachableSentence } from '@/lib/invitation-reach';
import { formatCount } from '@/lib/format-number';
import { StayForm } from '@/app/_components/stay-form';
import { MONO_ERROR_COPY } from './mono-error-copy';

export const metadata = { title: 'Invitations' };

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    reissued?: string;
    reissue_error?: string;
    slug_saved?: string;
    slug_error?: string;
    mono_saved?: string;
    mono_error?: string;
    invite?: string;
    n?: string;
  }>;
};

// One refusal reason, one sentence — sourced from the availability module so a
// reason added there can never arrive here with no copy and render as its own
// bare key ("forwarding"). A refusal nobody can read is a refusal in silence.
const SLUG_ERROR_COPY: Record<string, string> = {
  ...SLUG_CONFLICT_MESSAGE,
  taken: 'That address is already taken by another event.',
  // I-02 (final check): the refusal used to print as the bare key "needs_custom_address".
  needs_custom_address: 'Choosing your own address isn’t open for this event. Your address stays as it is.',
};
/** A refusal this page has no sentence for is said plainly — never the raw key from the address bar. */
const SLUG_ERROR_FALLBACK = 'That address was not saved. Please try again.';


export default async function InvitationAdminPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;
  const search = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();
  // 🔗 Every guest's own link and QR is on this page: it opens for who may mark an invitation sent.
  if (!(await maySendInvitations(eventId))) return <InvitationsAreSentBy />;
  const supabase = await createClient();
  // The couple's own words for roles (owner 2026-09-30).
  const roleNames = await loadRoleNames(supabase, eventId, 'InvitationAdminPage.roleNames');

  const { data: event, error: eventError } = await supabase
    .from('events')
    .select(
      /* `venue_name` left this read on 2026-09-29: the per-guest message is the
         owner's shorter one now (name · event · date · their link · their QR)
         and names no venue — its facts come from `loadInviteSetup`, shared with
         the guest list's Send invite. */
      // + the CANONICAL monogram list and the QR look's two columns
      // (lib/qr-look.server.ts) — every code on this page wears the event's look.
      `event_id, public_id, slug, ${QR_LOOK_COLUMNS}, ${EVENT_CLOCK_COLUMNS}`,
    )
    .eq('event_id', eventId)
    .maybeSingle();
  // ⚠ the event record. Degrades rather than claiming.
  if (eventError) {
    logQueryError('InvitationPage.event', eventError, { eventId }, 'graceful_degrade');
  }
  if (!event) redirect(`/dashboard/${eventId}`);

  const [guestsRead, codes, inviteSetup] = await Promise.all([
    fetchGuestsByEventMeasured(supabase, eventId),
    readGuestCodes(supabase, eventId),
    /* The ONE message builder's inputs — the event's words and the couple's own
       wording — shared with the guest list's Send invite (2026-09-29). */
    loadInviteSetup(supabase, eventId),
  ]);
  // 🔌 A refused guest read is never a page of nobody (reads-are-honest, 2026-11-02 audit #14).
  if (!guestsRead.measured || !codes) {
    return (
      <section className="mx-auto w-full max-w-3xl tab:max-w-3xl px-4 py-6">
        <ReadRefusedNotice what="your guest list" />
      </section>
    );
  }
  const guests = guestsRead.rows.map((g) => ({ ...g, qr_token: codes.get(g.guest_id) ?? '' })).filter((g) => g.qr_token);
  /* Counted from the rows already in hand — no second query for a number the
     page has already read. */
  const invitationsMarked = guests.filter((g) => g.invitation_sent_at !== null).length;
  const unreachableLine = unreachableSentence(invitationReach(guests));

  const monogram = resolveMonogram(event);

  // THE LOOK every code on this page wears (owner 2026-09-27, lib/qr-look.ts):
  // the Setnayan mark in the centre for a free event; the couple's own logo,
  // shape, pattern and palette ink on Event Pro. The old "Custom QR per
  // guest" product (palette-tinted modules behind its own SKU) folded into Pro,
  // so there is no second branch here any more — one look, one renderer.
  //
  // Resolved with the ADMIN client: Pro is an EVENT-level fact, but `orders`
  // RLS is purchaser-scoped, so a co-host who didn't personally place the order
  // would otherwise be shown the free look. The !event redirect above is the
  // membership authorization. A failed read degrades to the free look.
  const look = await resolveEventQrLook(await eventEntitlementClient(eventId), eventId, event);

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';
  // Canonical URL form for the printed/shared QRs — nested /u/ under the cutover
  // flag, bare root otherwise (resolve self-noops OFF; no query pre-cutover).
  const ownerSlug = await resolveEventOwnerSlug(createAdminClient(), eventId);
  const qrEntries = await Promise.all(
    guests.map(async (g) => ({
      guestId: g.guest_id,
      url: buildInvitationUrl({ appUrl, slug: event.slug ?? eventId, qrToken: g.qr_token, ownerSlug }),
      svg: await renderInvitationQrSvg({
        appUrl,
        slug: event.slug ?? eventId,
        qrToken: g.qr_token,
        look,
        ownerSlug,
      }),
    })),
  );
  const qrByGuest = new Map(qrEntries.map((e) => [e.guestId, e]));
  /* An unnamed +1 is named by who brings them ("Pacita Reyes’s +1 · TBA"), as on the guest list: a card that read
     only "+1 · TBA" beside a QR could not be handed to anyone. */
  const guestById = new Map(guests.map((g) => [g.guest_id, g]));
  const seatIndex = plusOneSeatIndexes(guests.map((g) => ({ guest_id: g.guest_id, plus_one_of: g.plus_one_of_guest_id })));
  const shownName = (g: (typeof guests)[number]): string => {
    const host = g.plus_one_of_guest_id ? guestById.get(g.plus_one_of_guest_id) : undefined;
    return (host && plusOneOfWords(g, host, seatIndex.get(g.guest_id) ?? 0).name) || guestDisplayName(g);
  };
  const nameByGuest = new Map(guests.map((g) => [g.guest_id, shownName(g)]));

  const reissuedGuestId = search.reissued ?? null;
  const reissueError = search.reissue_error ?? null;

  // Build ④ rotation metadata — read defensively: the qr_token_rotated_at
  // column lands with migration 20270917400000; before it applies (or on any
  // read error) this map is simply empty and the page renders as before.
  const rotatedAtByGuest = new Map<string, string>();
  // ⛔ A refused read used to be logged and then drawn as "nobody's link was renewed" — the claim the warning
  // below names (audit 2026-11-17). It is now said above the list.
  let rotationsUnread = false;
  try {
    const { data: rotatedRows, error: rotatedRowsError } = await readWhole(() =>
      createAdminClient()
        .from('guests')
        .select('guest_id, qr_token_rotated_at', { count: 'exact' })
        .eq('event_id', eventId)
        .not('qr_token_rotated_at', 'is', null)
        .order('guest_id'),
    );
    // ⚠ guests whose invite links were rotated. Refused, the page reads as though none
    // ⚠ were, which is a claim about who can still get in.
    if (rotatedRowsError) {
      logQueryError('InvitationPage.rotatedRows', rotatedRowsError, { eventId }, 'graceful_degrade');
      rotationsUnread = true;
    }
    for (const r of rotatedRows ?? []) {
      if (r.qr_token_rotated_at) rotatedAtByGuest.set(r.guest_id, r.qr_token_rotated_at);
    }
  } catch {
    // pre-migration / degraded read — no badges, nothing else changes
  }

  // The Day (the one clock — 06:00 on the day → 06:00 the morning after the last day, at the venue): the confirm
  // dialog escalates to a typed confirm — rotating mid-event kills the guest's printed place card and the check-in
  // desk scan within one refresh.
  const dayOfLive = eventClockNow(event).theDayOpen;

  const slugSaved = search.slug_saved === '1';
  const slugErrorKey = search.slug_error ?? null;
  const slugError = slugErrorKey
    ? (SLUG_ERROR_COPY[slugErrorKey] ?? SLUG_ERROR_FALLBACK)
    : null;

  const monoSaved = search.mono_saved === '1';
  // I-04 (final check): the Mark sent actions came back with `?invite=…` and the page never read it.
  const inviteMarkedN = Number.parseInt(search.n ?? '', 10);
  const inviteLine: { tone: 'alert' | 'status'; text: string } | null =
    search.invite === 'failed'
      ? { tone: 'alert', text: "Couldn't save that. Nothing changed — try again." }
      : search.invite === 'none'
        ? { tone: 'alert', text: 'Pick at least one guest first.' }
        : (search.invite === 'marked' || search.invite === 'unmarked') && Number.isFinite(inviteMarkedN)
          ? {
              tone: 'status',
              text: `${formatCount(inviteMarkedN)} guest${inviteMarkedN === 1 ? '' : 's'} marked ${
                search.invite === 'marked' ? 'sent' : 'not sent yet'
              }.`,
            }
          : null;
  const monoErrorKey = search.mono_error ?? null;
  const monoError = monoErrorKey
    ? (MONO_ERROR_COPY[monoErrorKey] ?? decodeURIComponent(monoErrorKey))
    : null;

  // Public landing URL for the event.
  const publicLandingUrl = event.slug
    ? publicEventUrl(appUrl, event.slug, ownerSlug)
    : null;

  const slugAction = updateEventSlug.bind(null, eventId, 'invitation');
  const monoAction = updateMonogram.bind(null, eventId);

  // Render a single preview-size QR using the first guest's token so the
  // couple can see exactly what their guests' QRs look like with the
  // current monogram + color.
  const previewGuest = guests[0];
  const previewQrSvg = previewGuest
    ? await renderInvitationQrSvg({
        appUrl,
        slug: event.slug ?? eventId,
        qrToken: previewGuest.qr_token,
        look,
        ownerSlug,
      })
    : null;
  const defaultDerived = deriveMonogram(event.display_name);

  return (
    <section className="space-y-6 tab:mx-auto tab:w-full tab:max-w-3xl">
      {rotationsUnread ? <ReadRefusedNotice what="which guests’ invite links were renewed" partial /> : null}
      <PageMasthead
        titleNode={
          <>
            {formatCount(guests.length)} guest{guests.length === 1 ? '' : 's'} · QRs &amp; print sheet
          </>
        }
        actions={
          <div className="flex gap-2">
            <Link
              href={`/dashboard/${eventId}/invitation/print`}
              className="button-secondary"
              target="_blank"
            >
              Print sheet (A4)
            </Link>
            {/* A batch of guest tags is a desk job, not 180 taps on a phone. */}
            <TagListDownload
              rows={qrEntries.map((e) => ({
                name: nameByGuest.get(e.guestId) ?? 'Guest',
                url: e.url,
              }))}
              eventName={event.display_name ?? null}
            />
          </div>
        }
      />

      {inviteLine ? (
        <p
          role={inviteLine.tone}
          className={`text-sm ${inviteLine.tone === 'alert' ? 'text-danger-600' : 'text-ink'}`}
        >
          {inviteLine.text}
        </p>
      ) : null}

      {reissuedGuestId ? (
        <p
          role="status"
          className="rounded-md border border-success-300/60 bg-success-50 px-4 py-3 text-sm text-success-800"
        >
          QR replaced. The previously printed QR and every shared link for this guest are now
          invalid — reprint and re-send their card. Their RSVP, seat, and photos are unchanged.
        </p>
      ) : null}

      {reissueError ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          Couldn&rsquo;t replace that QR: {reissueError}
        </p>
      ) : null}

      {/* Branding: monogram in QR center + hero */}
      <section className="sn-tile p-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="sn-eye">
              Branding
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">Your logo</h2>
            <p className="mt-1 text-sm text-ink/60">
              Appears in the center of every guest&rsquo;s QR + on the hero of their personal
              invitation page.
            </p>
          </div>
          {previewQrSvg ? (
            <div
              aria-label="QR preview with your logo"
              className="qr-slot h-32 w-32 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-white p-2 [&_svg]:h-full [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: previewQrSvg }}
            />
          ) : null}
        </header>

        <StayForm door="invitation.updateMonogram" action={monoAction} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input type="hidden" name="event_id" value={eventId} />
          <div className="space-y-1.5">
            <label htmlFor="monogram_text" className="block text-sm font-medium text-ink">
              Logo text
            </label>
            <input
              id="monogram_text"
              name="monogram_text"
              defaultValue={event.monogram_text ?? ''}
              maxLength={12}
              placeholder={defaultDerived}
              className="input-field font-serif text-base italic"
            />
            <p className="text-xs text-ink/50">
              Defaults to <code className="font-mono">{defaultDerived}</code> from your
              event name. Up to 12 characters.
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="monogram_color" className="block text-sm font-medium text-ink">
              Color
            </label>
            <input
              id="monogram_color"
              name="monogram_color"
              type="color"
              defaultValue={event.monogram_color ?? '#C97B4B'}
              className="h-11 w-20 cursor-pointer rounded-md border border-ink/15 bg-cream p-1"
            />
          </div>
          <div className="flex items-end">
            <SubmitButton className="button-primary w-full sm:w-auto" pendingLabel="Saving…">
              Save logo
            </SubmitButton>
          </div>
        </StayForm>

        {monoError ? (
          <p role="alert" className="mt-3 text-xs text-terracotta-700">
            {monoError}
          </p>
        ) : null}
        {monoSaved ? (
          <p role="status" className="mt-3 text-xs text-success-700">
            Logo saved. Every guest&rsquo;s QR and invitation page now use it.
          </p>
        ) : null}
      </section>

      {/* Invitation site URL + slug editor */}
      <section className="sn-tile p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <p className="sn-eye">
              Your Event Hub
            </p>
            {publicLandingUrl ? (
              <p className="break-all font-mono text-sm text-ink/75">{publicLandingUrl}</p>
            ) : (
              <p className="text-sm text-ink/60">No slug set yet — pick one below.</p>
            )}
          </div>
          {publicLandingUrl ? (
            <Link
              href={publicLandingUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-mulberry px-4 py-2 text-sm font-medium text-cream hover:bg-mulberry-600"
            >
              Preview as guest
              <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          ) : null}
        </div>

        <div className="mt-4">
          <SlugField
            eventId={eventId}
            initialSlug={event.slug ?? ''}
            saveAction={slugAction}
          />
        </div>
        {slugError ? (
          <p role="alert" className="mt-2 text-xs text-terracotta-700">
            {slugError}
          </p>
        ) : null}
        {slugSaved ? (
          <p role="status" className="mt-2 text-xs text-success-700">
            Slug saved.
          </p>
        ) : null}
      </section>

      {/*
        HOW MANY STILL NEED THEIRS — the question a couple actually has.

        🔑 THIS NUMBER CAN NOW FALL, which is the whole reason it is allowed to
        exist. The guest list's old "N to send" counted the same column while
        NOTHING in the product wrote to it, so it was frozen forever beside
        three siblings whose numbers moved; it was removed rather than faked
        (`lib/the-invite-step-counts-what-is-true.test.ts`). `markGuestInvitationSent`
        is the writer that was missing, so counting is honest again.

        ⚠ It counts what the couple RECORDED, not what any system delivered —
        Setnayan sends none of these. The wording says "marked", never "sent".
      */}
      {/*
        WHO CANNOT BE REACHED AT ALL — CTRL-B4 build 3.

        🔑 A SCREEN THAT REPORTS ONLY "MARKED" IS A LIE OF OMISSION HERE.
        Measured 2026-09-22: 146 guests, 5 with an email, 0 with a mobile only —
        so 141 people cannot be sent anything by any channel. "3 marked" is true
        and useless next to that; the number that decides what the couple does
        next is the one that was missing.

        Rendered immediately beside the marked count on purpose, and asserted
        that way by `the-invitation-says-who-it-cannot-reach.test.ts`, so a
        later change cannot keep one number and quietly drop the other.
      */}
      {guests.length > 0 && unreachableLine ? (
        <div className="mb-2 flex flex-wrap items-center gap-3" data-invite-unreachable="">
          <p className="text-xs text-ink/60">{unreachableLine}</p>
          <Link href={routes.dashboard.guests.index(eventId)} className={actionButtonClass('neutral')}>
            <UserPlus aria-hidden strokeWidth={1.75} />
            <span className="lbl">Add emails</span>
          </Link>
        </div>
      ) : null}
      {/* R3 (owner 27 Nov): nothing is said at 0 marked — no line that explains how to use the page. */}
      {guests.length > 0 && invitationsMarked === 0 ? null : guests.length > 0 ? (
        <p className="mb-2 text-xs text-ink/60">
          {invitationsMarked === guests.length ? (
            <>All {formatCount(guests.length)} marked as handed out.</>
          ) : (
            <>
              <span className="font-medium text-ink/80">{formatCount(invitationsMarked)}</span> of {formatCount(guests.length)}{' '}
              marked as handed out &mdash; {formatCount(guests.length - invitationsMarked)} still to go.
            </>
          )}
        </p>
      ) : null}

      {/* Guest table */}
      <div className="hidden overflow-hidden rounded-xl border border-ink/10 sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/[0.03] text-[11px] uppercase tracking-[0.12em] text-ink/55">
            <tr>
              <th className="px-4 py-3 font-medium">QR</th>
              <th className="px-3 py-3 font-medium">Guest</th>
              <th className="px-3 py-3 font-medium">Role</th>
              <th className="px-3 py-3 font-medium">RSVP</th>
              <th className="px-3 py-3 font-medium">Personal URL</th>
              <th className="px-3 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {guests.map((guest) => {
              const qr = qrByGuest.get(guest.guest_id);
              const reissueAction = reissueGuestToken.bind(null, eventId, guest.guest_id);
              /* One message per guest, carrying THAT guest's own link. Null when
                 they have no link yet — the modal then offers no Copy button. */
              const inviteMessage = buildGuestInviteMessage({
            ...inviteSetup.facts,
            formalName: guestNameAsGiven(guest, inviteSetup.facts.nameStyle),
            firstName: guest.first_name,
            guestName: guestDisplayName(guest),
            inviteUrl: qr?.url ?? '',
            template: inviteSetup.template,
          });
              const markSentAction = markGuestInvitationSent.bind(null, eventId, guest.guest_id);
              return (
                <tr key={guest.guest_id} className="border-t border-ink/5 align-top">
                  <td className="px-4 py-3">
                    <div
                      aria-label={`QR for ${shownName(guest)}`}
                      className="qr-slot inline-block h-16 w-16 overflow-hidden rounded bg-white p-1 [&_svg]:h-full [&_svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: qr?.svg ?? '' }}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <Link
                      href={`/dashboard/${eventId}/guests/${guest.guest_id}`}
                      className="font-medium text-ink hover:text-terracotta"
                    >
                      {shownName(guest)}
                    </Link>
                    <p className="text-xs text-ink/55">{guest.email ?? guest.mobile ?? '—'}</p>
                  </td>
                  <td className="px-3 py-3 text-ink/70">{guestRoleLabel(guest.role, roleNames)}</td>
                  <td className="px-3 py-3 text-ink/70">{RSVP_LABELS[guest.rsvp_status]}</td>
                  <td className="px-3 py-3">
                    <code className="block break-all font-mono text-[10px] leading-relaxed text-ink/60">
                      {qr?.url}
                    </code>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex items-center justify-end gap-3">
                      {qr ? (
                        <QrActions
                          url={qr.url}
                          download={{
                            // The same PNG route the guest drawer shows and every
                            // guest surface saves — in the event's look.
                            href: `/api/website/qr/guest/${guest.guest_id}`,
                            filename: qrFileName(guestDisplayName(guest), 'png'),
                            label: 'PNG',
                          }}
                        />
                      ) : null}
                      {/* ⚖ SEND SITS BEFORE RE-ISSUE, and not only for reading order:
                          sending is the ordinary weekly act and re-issuing is the rare
                          repair. The common control goes first. */}
                      <GuestInviteModal
                        guestName={shownName(guest)}
                        message={inviteMessage}
                        sentAt={guest.invitation_sent_at}
                        markSent={markSentAction}
                      />
                      <ReissueQrButton
                        action={reissueAction}
                        guestName={shownName(guest)}
                        hasEmail={Boolean(guest.email)}
                        dayOfLive={dayOfLive}
                        rotatedAt={rotatedAtByGuest.get(guest.guest_id) ?? null}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile list */}
      <ul className="space-y-3 sm:hidden">
        {guests.map((guest) => {
          const qr = qrByGuest.get(guest.guest_id);
          const reissueAction = reissueGuestToken.bind(null, eventId, guest.guest_id);
          /* One message per guest, carrying THAT guest's own link. Null when
             they have no link yet — the modal then offers no Copy button. */
          const inviteMessage = buildGuestInviteMessage({
            ...inviteSetup.facts,
            formalName: guestNameAsGiven(guest, inviteSetup.facts.nameStyle),
            firstName: guest.first_name,
            guestName: guestDisplayName(guest),
            inviteUrl: qr?.url ?? '',
            template: inviteSetup.template,
          });
          const markSentAction = markGuestInvitationSent.bind(null, eventId, guest.guest_id);
          return (
            <li
              key={guest.guest_id}
              className="sn-row space-y-3 p-4"
            >
              <div className="flex items-start gap-3">
                <div
                  aria-label={`QR for ${shownName(guest)}`}
                  className="qr-slot h-20 w-20 shrink-0 overflow-hidden rounded bg-white p-1 [&_svg]:h-full [&_svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: qr?.svg ?? '' }}
                />
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <Link
                    href={`/dashboard/${eventId}/guests/${guest.guest_id}`}
                    className="inline-flex min-h-11 items-center font-medium text-ink hover:text-terracotta"
                  >
                    {shownName(guest)}
                  </Link>
                  <p className="text-xs text-ink/55">{guestRoleLabel(guest.role, roleNames)}</p>
                  <p className="text-xs text-ink/55">Reply: {RSVP_LABELS[guest.rsvp_status]}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {/* ⚖ SEND SITS BEFORE RE-ISSUE, and not only for reading order:
                    sending is the ordinary weekly act and re-issuing is the rare
                    repair. The common control goes first. */}
                <GuestInviteModal
                  guestName={shownName(guest)}
                  message={inviteMessage}
                  sentAt={guest.invitation_sent_at}
                  markSent={markSentAction}
                />
                <ReissueQrButton
                  action={reissueAction}
                  guestName={shownName(guest)}
                  hasEmail={Boolean(guest.email)}
                  dayOfLive={dayOfLive}
                  rotatedAt={rotatedAtByGuest.get(guest.guest_id) ?? null}
                />
                {qr ? (
                  <QrActions
                    url={qr.url}
                    download={{
                      href: `/api/website/qr/guest/${guest.guest_id}`,
                      filename: qrFileName(guestDisplayName(guest), 'png'),
                      label: 'Download PNG',
                    }}
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
