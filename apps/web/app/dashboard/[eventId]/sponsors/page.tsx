import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { BackButton } from '@/app/_components/back-button';
import { createClient } from '@/lib/supabase/server';
import { PartControls } from '../_components/closed-controls';
import { isDelegateWithoutArea } from '@/lib/event-viewer';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { NotSharedWithYou } from '../_components/not-shared-with-you';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  PRINCIPAL_PAIR_DEFAULT,
  PRINCIPAL_PAIR_MAX,
  PRINCIPAL_PAIR_MIN,
  SECONDARY_SLOTS_PER_TIER,
  SECONDARY_TIERS,
  SPONSOR_SIDE_LABEL,
  SPONSOR_TIER_HINT,
  SPONSOR_TIER_LABEL,
  sponsorRoleHonorific,
  type SponsorTier,
} from '@/lib/event-sponsors';
import { AddSponsorModal } from './_components/add-sponsor-modal';
import { SponsorCard, type EventMini, type SponsorRow } from './_components/sponsor-card';
import { PairTargetPicker } from './_components/pair-target-picker';
import { PageMasthead } from '@/app/_components/page-masthead';
import { addSponsor } from './actions';
import { readEventSponsorGuests, withRelationships } from '@/lib/sponsor-guests';
import { readGuestNotes } from '@/lib/guest-private-note.server';
import { placeSponsors, walksFor, type SponsorWalks } from '@/lib/sponsor-walks';
import { formatCount } from '@/lib/format-number';
import { InfoTip } from '@/app/_components/info-tip';
import { sponsorErrorWords } from './sponsor-error-copy';
import { ReadRefusedNotice } from '../_components/read-refused-notice';

export const metadata = {
  title: 'Sponsors',
  description: 'Coordinate your ninong, ninang, and secondary wedding sponsors.',
};

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    pairs?: string;
    added?: string;
    updated?: string;
    removed?: string;
    invited?: string;
    accepted?: string;
    declined?: string;
    error?: string;
  }>;
};

export default async function SponsorsPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const search = await searchParams;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Gate access — must be a current host on this event (via either
  // event_moderators or the legacy event_members couple row).
  const { data: modCheck, error: modCheckError } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .not('accepted_at', 'is', null)
    .is('removed_at', null)
    .maybeSingle();
  if (modCheckError) {
    logQueryError(
      'SponsorsPage.moderator',
      modCheckError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  let isHost = !!modCheck;
  if (!isHost) {
    const { data: legacy, error: legacyError } = await supabase
      .from('event_members')
      .select('member_type')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (legacyError) {
      logQueryError(
        'SponsorsPage.legacyMembership',
        legacyError,
        { event_id: eventId },
        'graceful_degrade',
      );
    }
    isHost = (legacy as { member_type: string } | null)?.member_type === 'couple';
  }
  if (!isHost) redirect('/dashboard');
  // The sponsors ARE guests: the page follows the guest list, as the guest list's own page does.
  if (isDelegateWithoutArea(await fetchEventViewer(supabase, eventId, user.id), 'guest_list')) {
    return <NotSharedWithYou title="Your principal sponsors" thing="guest list" />;
  }

  const admin = createAdminClient();

  // Event meta + sponsor rows both key off eventId and are independent — one
  // parallel batch instead of two serial reads (owner perf pass 2026-06-03).
  const [{ data: eventRow, error: eventRowError }, sponsorsRead, noteRead] = await Promise.all([
    // Event meta — used for the invitation template + page header.
    admin
      .from('events')
      .select('event_type, display_name, event_date, ceremony_type, secondary_ceremony_type, venue_name')
      .eq('event_id', eventId)
      .maybeSingle(),
    // 👥 Sponsors are GUESTS with a sponsor role (owner, brief Add 41 · A2-I14) — the guest list's own rows, the
    // same list the entourage and the printed invitation read. The old `event_sponsors` table is dropped (owner 27 Nov 2026).
    readEventSponsorGuests(admin, eventId),
    // 🔒 "Relationship" is the hosts' private note: read for a host alone.
    readGuestNotes(eventId),
  ]);
  const host = noteRead.state !== 'not_yours';
  const sponsorRows = sponsorsRead && noteRead.state === 'read' ? withRelationships(sponsorsRead, noteRead.notes) : sponsorsRead;
  if (eventRowError) {
    logQueryError('SponsorsPage.eventRow', eventRowError, { event_id: eventId }, 'graceful_degrade');
  }
  const event = (eventRow as EventMini | null) ?? {
    display_name: null,
    event_date: null,
    ceremony_type: null,
    venue_name: null,
  };

  // Principal sponsors stand at a wedding: any other event's people are on its guest list. A row that was not read sends
  // nobody away.
  const eventType = (eventRow as { event_type?: string | null } | null)?.event_type;
  if (eventType && eventType !== 'wedding') redirect(`/dashboard/${eventId}/guests`);

  // The Sponsors surface is the Catholic-Filipino ninong/ninang + cord/veil/
  // coin/candle machinery — none of which exists in a Nikah. A pure Muslim
  // wedding has no sponsors; its Nikah principals (wali/witness/imam/wakil) are
  // managed in the guest list + the Five-essentials card. So redirect a
  // muslim-primary wedding here, UNLESS it's a mixed ceremony with a non-muslim
  // (e.g. Catholic) secondary leg that legitimately uses sponsors.
  // PRIMARY-ONLY ON PURPOSE (P6a follow-up audit): lib/chinese-wedding.ts's
  // `ceremonyMatches` note names exactly this check as the one that must NOT read
  // both columns — "Muslim is the PRIMARY rite and nothing else carries it" is
  // the question, and the secondary column is already consulted just below.
  const secondaryCeremony =
    (event as { secondary_ceremony_type?: string | null })
      .secondary_ceremony_type ?? null;
  if (
    event.ceremony_type === 'muslim' &&
    (!secondaryCeremony || secondaryCeremony === 'muslim')
  ) {
    redirect(`/dashboard/${eventId}/guests`);
  }

  const eventName = event.display_name ?? 'Your event';
  const coupleNames = event.display_name ?? 'we';
  // A refused guest-list read is said below (A2-I13) — `sponsorRowsError`, before any slot is counted.
  const sponsorRowsError = sponsorRows === null;
  const sponsors: SponsorRow[] = sponsorRows ?? [];

  // Highest pair_index already in use — guards the picker.
  const highestUsedPair = sponsors.reduce(
    (max, s) => (s.pair_index && s.pair_index > max ? s.pair_index : max),
    0,
  );

  // Resolve target — query param ?pairs= wins, else default 4 (or higher if
  // the host has already added pairs above the default).
  const rawPairs = Number.parseInt(search.pairs ?? '', 10);
  const targetPairs = Number.isFinite(rawPairs)
    ? Math.max(
        Math.max(PRINCIPAL_PAIR_MIN, highestUsedPair),
        Math.min(PRINCIPAL_PAIR_MAX, rawPairs),
      )
    : Math.max(PRINCIPAL_PAIR_DEFAULT, highestUsedPair);

  // Bucket sponsors by tier for rendering.
  const principalSponsors = sponsors.filter((s) => s.sponsor_tier === 'principal');
  const { walks, waiting } = placeSponsors(principalSponsors, targetPairs);

  const secondaryByTier: Map<SponsorTier, SponsorRow[]> = new Map();
  for (const tier of SECONDARY_TIERS) {
    secondaryByTier.set(tier, sponsors.filter((s) => s.sponsor_tier === tier));
  }

  // Aggregate progress counters.
  const totalSlotsTarget = targetPairs * 2 + SECONDARY_TIERS.length * SECONDARY_SLOTS_PER_TIER;
  const filledCount = sponsors.length - waiting.length;
  const acceptedCount = sponsors.filter((s) => s.invitation_status === 'accepted').length;
  const declinedCount = sponsors.filter((s) => s.invitation_status === 'declined').length;
  const pendingCount = sponsors.filter((s) => s.invitation_status === 'pending').length;
  const invitedCount = sponsors.filter((s) => s.invitation_status === 'invited').length;

  // Notification copy for the inline status bar.
  const justAdded = search.added === '1';
  const justUpdated = search.updated === '1';
  const justRemoved = search.removed === '1';
  const justInvited = search.invited === '1';
  const justAccepted = search.accepted === '1';
  const justDeclined = search.declined === '1';
  // A2-I18: fixed words for a known key, the plain fallback otherwise — never the address bar's own text.
  const errorMessage = sponsorErrorWords(search.error);

  // A2-I13: a refused sponsor read is never "0 of N slots filled" with an Add button on every slot (pressing them
  // would add second copies of sponsors who are already there). The page says it could not read, and stops.
  if (sponsorRowsError) {
    return (
      <section className="sn-col space-y-6 pb-12">
        <BackButton route="/dashboard/[eventId]/sponsors" params={{ eventId }} />
        <PageMasthead title="Your principal sponsors" />
        <ReadRefusedNotice what="your sponsors" />
      </section>
    );
  }

  return (
    <section className="sn-col space-y-6 pb-12">
      <Link
        href={`/dashboard/${eventId}`}
        // 📐 Design template (rules 1 · 3): a page opened from somewhere else keeps its way back — a 44-px link, not a pill.
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sn-accent"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
        Back to {eventName}
      </Link>

      <PageMasthead
        title="Your principal sponsors"
      />

      {/* Inline status banner */}
      {errorMessage ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-700"
        >
          {errorMessage}
        </p>
      ) : justAdded ? (
        <Banner kind="success">Sponsor added.</Banner>
      ) : justUpdated ? (
        <Banner kind="success">Sponsor updated.</Banner>
      ) : justRemoved ? (
        <Banner kind="success">Sponsor removed.</Banner>
      ) : justInvited ? (
        <Banner kind="success">Marked invitation sent.</Banner>
      ) : justAccepted ? (
        <Banner kind="success">Saved their yes. They’re marked attending on your guest list.</Banner>
      ) : justDeclined ? (
        <Banner kind="info">Saved their reply.</Banner>
      ) : null}

      {/* Progress strip + pair-target picker */}
      <section className="sn-tile space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="sn-eye">
              Sponsor list progress
            </p>
            <p className="text-sm text-ink/65">
              {formatCount(filledCount)} of {formatCount(totalSlotsTarget)} slots filled
              {waiting.length > 0 ? ` · ${formatCount(waiting.length)} not in a walk` : ''} · {formatCount(acceptedCount)} accepted
              {invitedCount > 0 ? ` · ${formatCount(invitedCount)} awaiting response` : ''}
              {pendingCount > 0 ? ` · ${formatCount(pendingCount)} not yet invited` : ''}
              {declinedCount > 0 ? ` · ${formatCount(declinedCount)} declined` : ''}
            </p>
          </div>
          <PartControls area={null}>
            <PairTargetPicker eventId={eventId} currentTarget={targetPairs} highestUsedPair={highestUsedPair} />
          </PartControls>
        </div>

        {/* Slot meter — visual progress */}
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: totalSlotsTarget }).map((_, idx) => {
            const filled = idx < filledCount;
            return (
              <span
                key={idx}
                aria-hidden
                className={`block h-2 w-6 rounded-full ${
                  filled ? 'bg-terracotta/80' : 'bg-ink/10'
                }`}
              />
            );
          })}
        </div>
      </section>

      {noteRead.state === 'unread' ? (
        <p className="text-sm text-ink/70" data-sponsors-note-unread="">
          We couldn’t load what you wrote under Relationship. Reload in a moment. Nothing was lost.
        </p>
      ) : null}

      <PartControls area={null} say className="space-y-6">
      {/* PRINCIPAL SPONSORS */}
      <section
        id="tier-principal"
        className="sn-tile space-y-3 p-5"
      >
        <header className="space-y-1">
          <p className="sn-eye">
            {SPONSOR_TIER_LABEL.principal}s · {targetPairs} walking pair
            {targetPairs === 1 ? '' : 's'}
          </p>
          <h2 className="font-display text-2xl italic">Ninong & ninang</h2>
          <p className="max-w-prose text-sm text-ink/65">
            {SPONSOR_TIER_HINT.principal}
          </p>
          <p className="max-w-prose text-sm text-ink/65">
            A walk pairs two sponsors here. The order of the Wedding March is set on your guest list.
          </p>
        </header>

        <div className="space-y-4">
          {Array.from({ length: targetPairs }).map((_, idx) => {
            const pairIdx = idx + 1;
            const slot = walks.get(pairIdx) ?? { groom: null, bride: null };
            return (
              <PrincipalPairRow
                key={pairIdx}
                eventId={eventId}
                pairIndex={pairIdx}
                groomSponsor={slot.groom}
                brideSponsor={slot.bride}
                event={event}
                coupleNames={coupleNames}
                walks={walks}
                host={host}
              />
            );
          })}
        </div>

        {waiting.length > 0 ? (
          <div className="space-y-2 pt-2" data-sponsors-waiting="">
            <h3 className="text-sm font-semibold text-ink">Not in a walk · {formatCount(waiting.length)}</h3>
            <p className="text-sm text-ink/70">Pick a walk for each. If no walk has a place on their side, raise “Pairs to invite” above.</p>
            <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              {waiting.map((s) => (
                <SponsorCard key={s.id} sponsor={s} eventId={eventId} event={event} coupleNames={coupleNames} walk={{ now: null, open: walksFor(s, walks) }} />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* SECONDARY SPONSORS */}
      {SECONDARY_TIERS.map((tier) => {
        const rows = secondaryByTier.get(tier) ?? [];
        const slotsRequired = SECONDARY_SLOTS_PER_TIER;
        const filledSlots = rows.length;
        return (
          <section
            key={tier}
            id={`tier-${tier}`}
            className="sn-tile space-y-3 p-5"
          >
            <header className="space-y-1">
              <p className="sn-eye">
                {SPONSOR_TIER_LABEL[tier]}s · 2 individuals
              </p>
              <h2 className="font-display text-2xl italic">
                {tier === 'cord'
                  ? 'Cord sponsors'
                  : tier === 'veil'
                    ? 'Veil sponsors'
                    : tier === 'coin'
                      ? 'Coin sponsors (arrhae)'
                      : 'Candle sponsors'}
              </h2>
              <p className="max-w-prose text-sm text-ink/65">{SPONSOR_TIER_HINT[tier]}</p>
            </header>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Two slots side-by-side */}
              {[0, 1].map((slotIdx) => {
                const filled = rows[slotIdx] ?? null;
                if (filled) {
                  return (
                    <SponsorCard
                      key={filled.id}
                      sponsor={filled}
                      eventId={eventId}
                      event={event}
                      coupleNames={coupleNames}
                    />
                  );
                }
                return (
                  <AddSponsorModal
                    key={`empty-${tier}-${slotIdx}`}
                    eventId={eventId}
                    sponsorTier={tier}
                    side="neutral"
                    pairIndex={null}
                    triggerLabel={`Add ${tier} sponsor`}
                    formAction={addSponsor}
                    askRelationship={host}
                  />
                );
              })}
              {/* Extra slot if host has already exceeded SECONDARY_SLOTS_PER_TIER */}
              {filledSlots > SECONDARY_SLOTS_PER_TIER
                ? rows.slice(SECONDARY_SLOTS_PER_TIER).map((extra) => (
                    <SponsorCard
                      key={extra.id}
                      sponsor={extra}
                      eventId={eventId}
                      event={event}
                      coupleNames={coupleNames}
                    />
                  ))
                : null}
            </div>
          </section>
        );
      })}
      </PartControls>

      {/* 📐 DESIGN TEMPLATE (14 Nov 2026, rule 7): one line and the way to the list; the rest behind ⓘ. */}
      <div className="flex flex-wrap items-center justify-center gap-x-2 text-xs text-ink/70">
        <InfoTip label="Sponsors you add here are on your guest list." labelAs="span" labelClassName="text-ink/70">
          With their sponsor role, from the moment you add them. When you save their yes, they’re marked attending. Edit them anytime from your guest list.
        </InfoTip>
        <Link href={`/dashboard/${eventId}/guests`} className="inline-flex min-h-11 items-center font-medium text-terracotta-700">
          Your guest list
        </Link>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Banner({
  kind,
  children,
}: {
  kind: 'success' | 'info';
  children: React.ReactNode;
}) {
  const color =
    kind === 'success'
      ? 'border-success-300/60 bg-success-50/70 text-success-950'
      : 'border-ink/15 bg-cream text-ink/75';
  return (
    <p
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${color}`}
    >
      <CheckCircle2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
      {children}
    </p>
  );
}

function PrincipalPairRow({
  eventId,
  pairIndex,
  groomSponsor,
  brideSponsor,
  event,
  coupleNames,
  walks,
  host,
}: {
  eventId: string;
  pairIndex: number;
  groomSponsor: SponsorRow | null;
  brideSponsor: SponsorRow | null;
  event: EventMini;
  coupleNames: string;
  walks: SponsorWalks<SponsorRow>['walks'];
  /** A host of the event: the only one asked for "Relationship". */
  host: boolean;
}) {
  /* ⚖ OWNER 2026-10-01 (DECISION_LOG "THE GUEST LIST IS ONE PERSON PER ROW" +
     "A WALK AND A COUPLE ARE INDEPENDENT"): a principal pair here is two people
     who WALK together — never a couple. Each keeps their own full name; the
     line says "walks with", nothing more. */
  return (
    <div className="sn-row p-3 sm:p-4" data-principal-walk={pairIndex}>
      <p className="sn-eye mb-2">
        Walk {pairIndex}
      </p>
      {groomSponsor && brideSponsor ? (
        <p className="mb-2 break-words text-sm text-ink/70" data-walks-with="">
          {groomSponsor.full_name} walks with {brideSponsor.full_name}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        {/* Groom's side */}
        <div className="space-y-2">
          <p className="sn-eye">
            {SPONSOR_SIDE_LABEL[groomSponsor?.side ?? 'groom']} · {sponsorRoleHonorific('principal', 'groom')}
          </p>
          {groomSponsor ? (
            <SponsorCard
              sponsor={groomSponsor}
              eventId={eventId}
              event={event}
              coupleNames={coupleNames}
              walk={{ now: pairIndex, open: walksFor(groomSponsor, walks) }}
            />
          ) : (
            <AddSponsorModal
              eventId={eventId}
              sponsorTier="principal"
              side="groom"
              pairIndex={pairIndex}
              triggerLabel="Add sponsor"
              formAction={addSponsor}
                    askRelationship={host}
            />
          )}
        </div>

        {/* Bride's side */}
        <div className="space-y-2">
          <p className="sn-eye">
            {SPONSOR_SIDE_LABEL[brideSponsor?.side ?? 'bride']} · {sponsorRoleHonorific('principal', 'bride')}
          </p>
          {brideSponsor ? (
            <SponsorCard
              sponsor={brideSponsor}
              eventId={eventId}
              event={event}
              coupleNames={coupleNames}
              walk={{ now: pairIndex, open: walksFor(brideSponsor, walks) }}
            />
          ) : (
            <AddSponsorModal
              eventId={eventId}
              sponsorTier="principal"
              side="bride"
              pairIndex={pairIndex}
              triggerLabel="Add sponsor"
              formAction={addSponsor}
                    askRelationship={host}
            />
          )}
        </div>
      </div>
    </div>
  );
}
