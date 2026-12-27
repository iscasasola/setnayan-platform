import Link from 'next/link';
import { readWhole } from '@/lib/read-whole';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { redirect } from 'next/navigation';
import { ArrowLeft, Gift } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { NotSharedWithYou } from '../../_components/not-shared-with-you';
import { logQueryError } from '@/lib/supabase/error-detect';
import { getCurrentUser } from '@/lib/auth';
import { computeGuestStats, guestDisplayName, headcountForBasis, type GuestRole, type GuestSide } from '@/lib/guests';
import { SouvenirDesk, type DeskGuest, type DeskClaim } from './_components/souvenir-desk';
import { LiveRefresher } from '@/app/_components/live-refresher';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { theDayFor } from '@/lib/event-clock.server';
import { guestPhotoDisplayUrls } from '@/lib/uploads';
import { PASSED_AWAY, REPRESENTED_BY, REQUEST_ENTRY_SOURCE } from '@/lib/guests';
import { companionNames } from '@/lib/extra-seats';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { readGuestCodes } from '@/lib/guest-codes.server';
import { readCoupleScanClaims } from '@/lib/supplier-scan.server';
import { SupplierScanList } from './_components/supplier-scan-list';
import { shownTableRows } from '@/lib/table-auto-name.server';

export const metadata = { title: 'Souvenir table' };

type Props = { params: Promise<{ eventId: string }> };

type GuestRow = {
  guest_id: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  side: GuestSide;
  role: GuestRole;
  rsvp_status: 'pending' | 'attending' | 'declined' | 'maybe';
  photo_url: string | null;
  plus_one_name: string | null;
  plus_one_allowed: boolean | null;
  plus_one_of_guest_id: string | null;
  plus_one_name_confirmed_at: string | null;
  created_at: string | null;
};

export default async function SouvenirTablePage({ params }: Props) {
  const { eventId } = await params;

  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const supabase = await createClient();

  // Station crew = couple OR coordinator (matches guest_souvenir_claims RLS).
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('member_type', ['couple', 'coordinator'])
    .maybeSingle();
  if (!membership) redirect(`/dashboard/${eventId}`);

  // 🚨 THE DOOR CREW GATE IS A MEMBERSHIP CHECK, AND MEMBERSHIP IS NOT A GRANT.
  // Every accepted delegate is minted a `coordinator` event_members row by
  // trigger, so this passes for a helper the couple never shared the guest list
  // with — and their guest read then comes back 200, zero rows, no error. The
  // desk would open in full, promise "the headcount keeps itself", show an
  // expected count of 0, and refuse every QR scanned at it by blaming the guest
  // standing there. On the one day it matters.
  const viewer = await fetchEventViewer(supabase, eventId, user.id);
  if (isDelegateWithoutArea(viewer, 'guest_list')) {
    return <NotSharedWithYou title="Souvenir table" thing="guest list" />;
  }

  // 🔗 The codes a scan is matched against (also with no signal), only for somebody who may work this desk — the same
  // question its buttons ask. Anybody else sees the names and the states.
  const mayWork = viewer.isCouple || (await limitedHelperRefusal(eventId, 'guest_list')) === null;

  const [
    codes,
    { data: guestsRaw, error: guestsRawError },
    { data: assignmentsRaw, error: assignmentsRawError },
    { data: tablesRaw, error: tablesRawError },
    { data: claimsRaw, error: claimsRawError },
    { data: eventRow, error: eventRowError },
  ] = await Promise.all([
    mayWork ? readGuestCodes(supabase, eventId) : Promise.resolve(null),
    readWhole(() =>
      supabase
        .from('guests')
        .select(
          // 🪑 The +1 columns: who each guest brings is read off their seat rows in this same list (`companionNames`).
          'guest_id, first_name, last_name, display_name, side, role, rsvp_status, photo_url, plus_one_name, plus_one_allowed, plus_one_of_guest_id, plus_one_name_confirmed_at, created_at',
          { count: 'exact' },
        )
        .eq('event_id', eventId)
        .is('deleted_at', null)
        // 🛂 A request is not inside until Keep or Link.
        .neq('entry_source', REQUEST_ENTRY_SOURCE).eq(PASSED_AWAY, false).is(REPRESENTED_BY, null)
        .order('last_name')
        // Within one surname: as they were added (`id` runs on; an import shares one `created_at`).
        .order('id'),
    ),
    readWhole(() =>
      supabase
        .from('event_seat_assignments')
        .select('guest_id, table_id', { count: 'exact' })
        .eq('event_id', eventId)
        .order('assignment_id'),
    ),
    // 🪑 Each table under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
    shownTableRows(supabase, eventId),
    readWhole(() =>
      supabase
        .from('guest_souvenir_claims')
        .select('guest_id, claimed_at', { count: 'exact' })
        .eq('event_id', eventId)
        .order('guest_id'),
    ),
    supabase.from('events').select(EVENT_CLOCK_COLUMNS).eq('event_id', eventId).maybeSingle(),
  ]);
  // 🎟 Suppliers' scans at this event, with names — under the couple's own access (null = unread, said so).
  const supplierScans = await readCoupleScanClaims(supabase, eventId).catch((err) => {
    logQueryError('GuestSouvenirsPage.supplierScans', err, { event_id: eventId });
    return null;
  });
  if (guestsRawError) {
    logQueryError('GuestSouvenirsPage.guestsRaw', guestsRawError, { event_id: eventId }, 'graceful_degrade');
  }
  if (assignmentsRawError) {
    logQueryError('GuestSouvenirsPage.assignmentsRaw', assignmentsRawError, { event_id: eventId }, 'graceful_degrade');
  }
  if (tablesRawError) {
    logQueryError('GuestSouvenirsPage.tablesRaw', tablesRawError, { event_id: eventId }, 'graceful_degrade');
  }
  if (claimsRawError) {
    logQueryError('GuestSouvenirsPage.claimsRaw', claimsRawError, { event_id: eventId }, 'graceful_degrade');
  }
  if (eventRowError) {
    logQueryError('GuestSouvenirsPage.eventRow', eventRowError, { event_id: eventId }, 'graceful_degrade');
  }
  const somethingRefused = (mayWork && codes === null) || Boolean(guestsRawError) || Boolean(assignmentsRawError) || Boolean(tablesRawError) || Boolean(claimsRawError);

  const tableLabelById = new Map<string, string>();
  for (const t of tablesRaw ?? []) {
    tableLabelById.set(t.table_id, (t.link_group_label?.trim() || t.table_label || '').trim());
  }
  const tableByGuestId = new Map<string, string>();
  for (const a of assignmentsRaw ?? []) {
    const label = tableLabelById.get(a.table_id);
    if (label) tableByGuestId.set(a.guest_id, label);
  }

  // ⚠ RESOLVE THE REF, DO NOT HAND IT TO AN <img>. `photo_url` holds an
  // `r2://…` reference, not a URL — a raw one renders a broken-image glyph and
  // nothing else. Guaranteed to bite an RSVP selfie: the selfie writers refuse
  // anything that is not an r2:// ref, and a selfie REPLACES the Google avatar
  // that would otherwise have passed through verbatim.
  const photoDisplayUrls = await guestPhotoDisplayUrls(
    (guestsRaw ?? []) as GuestRow[],
    eventId,
  );

  const roster = (guestsRaw ?? []) as GuestRow[];
  const guests: DeskGuest[] = roster.map((g) => ({
    guestId: g.guest_id,
    name: guestDisplayName(g),
    // 🚪 W1: the progress counts souvenirs given AMONG the guests coming (`arrivalsAmongComing`), the rest apart.
    rsvpStatus: g.rsvp_status,
    photoUrl: g.photo_url ? photoDisplayUrls[g.photo_url] ?? null : null,
    // 🪑 Every named seat, from the rows — never the one-name mirror alone (lib/extra-seats.ts `companionNames`).
    plusOneNames: companionNames(g, roster),
    qrToken: codes?.get(g.guest_id) ?? null,
    tableLabel: tableByGuestId.get(g.guest_id) ?? null,
  }));

  // A2-E1: the total is the guests expected at the door, read through the ONE headcount reader (attending only, as the
  // check-in desk's "expected" is) — never every row on the list (declined, no reply, maybe).
  // The desk's row carries every column the one reader looks at (rsvp_status and the +1 columns); the count filters
  // (requests, passed away, represented) are already applied by the query above, as `countsTowardEvent` would.
  const expected = headcountForBasis(computeGuestStats(roster as unknown as Parameters<typeof computeGuestStats>[0]), 'attending');

  const claims: DeskClaim[] = (claimsRaw ?? []).map((c) => ({
    guestId: c.guest_id,
    claimedAt: c.claimed_at,
  }));

  return (
    <div className="mx-auto w-full max-w-2xl tab:max-w-3xl px-4 py-6 sm:px-6">
      <Link
        href={`/dashboard/${eventId}/guests`}
        className="inline-flex items-center gap-1.5 text-sm text-ink/60 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Back to guest list
      </Link>

      {somethingRefused ? (
        <ReadRefusedNotice
          className="mt-3"
          partial
          what="a guest, their table, or who has already collected"
        />
      ) : null}

      <header className="mt-3 space-y-1">
        <h1 data-page-name="" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Gift className="h-6 w-6 text-terracotta" /> Souvenir table
        </h1>
        <p className="text-sm text-ink/60">
          Scan a guest&rsquo;s QR (or search their name) as you hand out the giveaway —
          the count keeps itself, so no one gets missed or double-served.
        </p>
      </header>

      <div className="mt-5">
        {/* A2-E2: a refused guest read stops the desk (never "0 / 0" with every scan blamed on the guest). */}
        {guestsRawError ? (
          <ReadRefusedNotice what="the guest list for this table" />
        ) : (
          <SouvenirDesk eventId={eventId} mayScan={codes !== null} guests={guests} initialClaims={claims} expected={expected} />
        )}
      </div>

      <SupplierScanList claims={supplierScans} />

      {/* Day-of: silently re-pull so a guest added at the door appears here. */}
      {/* ⏱ The Day's instants from the one clock (venue zone, last day) — never the phone's own midnight. */}
      <LiveRefresher eventDate={theDayFor(eventRow)} />
    </div>
  );
}
