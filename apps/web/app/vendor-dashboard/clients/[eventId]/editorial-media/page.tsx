import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientOfThisShop, clientsAreClosed, dayReach } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ClientNotOpen, NotYourClient } from '../_components/not-your-client';
import { NOT_YOUR_CLIENT, partReadOutcome } from '@/lib/vendor-part-read';
import { routes } from '@/lib/routes';
import { hubHref } from '@/lib/hub-events';
import { getEditorialEligibility } from '@/lib/editorial-vendor-media';
import { storyAddsClosedWords, storyAddsOpensWords, storyAddsUntilWords } from '@/lib/story-photo-adds';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import type { ExistingMedia } from './_components/editorial-media-studio';
import { EditorialMediaBody, type EditorialEligibilityView } from './editorial-media-body';
import { ownAcceptedCredit } from '@/lib/work-credits.server';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { EventLockedPage } from '@/app/vendor-dashboard/_components/event-locked-by-fee';

export const metadata = { title: 'From your camera · Supplier' };

/**
 * Vendor "From Your Vendors" submit surface (iteration 0046, Inc 2). Visible
 * only to the couple's RECOMMENDED pick (event_vendors.selection_match_rank=1)
 * for a category on this event, for 30 days after it (lib/story-photo-adds.ts). They add up to 3 photos + 3 five-second clips
 * of their day-of service; clips bake to a boomerang in the browser. The media
 * is checked by the picture screen, then the hosts choose what enters their Story.
 */
export default async function VendorEditorialMediaPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // ── THE BOOKING FEE UNLOCKS THE EVENT (owner, 2026-09-20) ────────────────
  // A per-event workroom is item 1/5/6/7 of the ruling. Flag OFF ⇒ the stage is
  // always 'unlocked' and this is a no-op. Flag ON and the fee unsettled ⇒ a
  // PAGE that says the amount, the due date and where to pay — never a redirect
  // and never a 404.
  // 🤝 A shop here on the hosts' credit alone ("They worked our event") has no booking, so no charge was ever made and
  // it has no brief to ask. A charge that exists still decides, credit or not. Asked on the shop's OWN session: the
  // table shows a shop only its own credits.
  // 🔑 Asked of the shop they stand in, before anything of the shop's is read.
  const [door, credited] = await Promise.all([
    clientOfThisShop(supabase, user.id, profile.vendor_profile_id, eventId),
    ownAcceptedCredit(supabase, eventId, profile.vendor_profile_id),
  ]);
  if (door !== 'open' && !credited) return <ClientNotOpen door={door} eventId={eventId} vendorProfileId={profile.vendor_profile_id} />;
  const feeGate = await resolveEventFeeGate(profile.vendor_profile_id, eventId);
  const owesNothing = credited && feeGate.access.reason === 'no_charge';
  if (feeGate.stage !== 'unlocked' && !owesNothing) {
    return <EventLockedPage eventId={eventId} gate={feeGate} />;
  }

  const backTo = (await clientsAreClosed(supabase, user.id, profile.vendor_profile_id)) ? { href: hubHref(eventId), label: 'the Hub' } : null;

  // The client's own page and its other parts ask this brief first; this part asks it too. Its gates are an answer —
  // back to Clients, as always. A brief that did not answer is SAID, with no event name on the line.
  const { data: brief, error: briefErr } = await supabase.rpc('get_vendor_event_brief', { p_event_id: eventId });
  const briefRead = partReadOutcome(briefErr, brief);
  // Somebody else's client: said here as on the client's page, with who can open it.
  if (briefErr?.message === NOT_YOUR_CLIENT && !credited) return <NotYourClient eventId={eventId} vendorProfileId={profile.vendor_profile_id} />;
  if (briefRead === 'gate' && !credited) redirect(routes.vendorDashboard.customersList());
  if (briefRead === 'failed') {
    logQueryError('VendorEditorialMedia.brief', briefErr!, { eventId }, 'graceful_degrade');
    return (
      <EditorialMediaBody eventId={eventId} eventName={null} vendorProfileId={profile.vendor_profile_id} view={{ kind: 'unread' }} backTo={backTo} />
    );
  }

  const admin = createAdminClient();
  // ⏱ ONE ROUND TRIP: the eligibility and the event's name ask nothing of each other. Only the eligibility can throw,
  // and it was the first of the two, so the batch rejects exactly when, and with what, it did alone.
  const [eligibility, { data: ev, error: evErr }] = await Promise.all([
    getEditorialEligibility(admin, eventId, profile.vendor_profile_id),
    admin.from('events').select('display_name').eq('event_id', eventId).maybeSingle(),
  ]);
  // Hard gate (matches the submit action): the couple's recommended pick, while adding is open. Once it has closed the
  // shop still sees, and may remove, what it added.
  const { adds, gate } = eligibility;
  const reach = await dayReach(supabase, user.id, profile.vendor_profile_id, eventId);
  const mayUse = (adds === 'open' || adds === 'closed') && Boolean(eligibility.eventVendorId ?? eligibility.creditId);

  if (evErr) console.error('[supabase-error] editorial-media: event name read', evErr);

  // Existing submissions by this vendor on this event (any moderation state —
  // the vendor sees their own pending/blocked rows with a status).
  let existing: ExistingMedia[] = [];
  // C-5 (supplier audit 2026-11-17): a REFUSED read hid "Already on their editorial" and showed the full allowance.
  let existingUnread = false;
  if (mayUse) {
    const { data: rows, error: rowsErr } = await admin
      .from('editorial_vendor_media')
      .select('media_id, media_type, still_r2_key, boomerang_r2_key, caption, moderation_state, hidden_by_couple, status, created_by')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (rowsErr) {
      console.error('[supabase-error] editorial-media: own submissions read', rowsErr);
      existingUnread = true;
    }
    existing = await Promise.all(
      ((rows ?? []) as Array<Record<string, unknown>>).map(async (r) => ({
        mediaId: String(r.media_id),
        type: r.media_type === 'clip' ? ('clip' as const) : ('photo' as const),
        stillUrl: (await displayUrlForStoredAsset(String(r.still_r2_key ?? ''))) ?? '',
        boomerangUrl:
          r.media_type === 'clip'
            ? await displayUrlForStoredAsset(String(r.boomerang_r2_key ?? ''))
            : null,
        caption: (r.caption as string | null) ?? null,
        moderationState: String(r.moderation_state ?? 'unscreened'),
        hiddenByCouple: Boolean(r.hidden_by_couple),
        mayRemove: reach === 'change' || (reach === 'day' && r.created_by === user.id),
        chosen: r.status === 'approved' ? 'in' : r.status === 'rejected' ? 'out' : 'waiting',
      })),
    );
  }

  const view: EditorialEligibilityView = eligibility.unread
    ? { kind: 'unread' }
    : mayUse
    ? !reach
      ? { kind: 'look', existing, existingUnread }
    : adds === 'closed'
      ? { kind: 'closed', existing, existingUnread, words: storyAddsClosedWords(gate) }
      : { kind: 'open', existing, existingUnread, until: storyAddsUntilWords(gate) }
    : eligibility.isRecommendedPick
      ? { kind: 'almost', disputed: Boolean(eligibility.isDisputed), opens: storyAddsOpensWords(gate) }
      : { kind: 'not-recommended' };
  return (
    <EditorialMediaBody
      eventId={eventId}
      eventName={evErr ? null : ((ev?.display_name as string | null) ?? null)}
      vendorProfileId={profile.vendor_profile_id}
      view={view}
      backTo={backTo}
    />
  );
}
