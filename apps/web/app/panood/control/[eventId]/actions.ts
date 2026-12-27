'use server';

import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { redirect } from 'next/navigation';
import { studioHubHref } from '@/lib/studio-hub';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { filmInsertFromLink } from '@/lib/event-films';
import { createAdminClient } from '@/lib/supabase/admin';
import { PANOOD_REFUSAL } from '@/lib/stay-doors/pubPanood';
import { authReadFailed } from '@/lib/auth-read';
import { readMayRunLiveStudio } from '@/lib/panood-control-room-access';
import {
  bindChannelCamera as bindChannelCameraSeat,
  reissueChannelCamera,
  revokeChannelCamera,
} from '@/lib/live-studio-channel-cameras';
import {
  canAddZone,
  computeNextZoneIndex,
  normalizeZoneInput,
  normalizeZoneLabel,
  normalizeVenueLabel,
} from '@/lib/live-studio-roam-zones';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import { eventSkuActive } from '@/lib/entitlements';
import {
  LIVE_STUDIO_SKU,
  channelForZoneIndex,
  liveStudioControlPath,
} from '@/lib/live-studio-control';
import {
  LOWER_THIRD_SUBTITLE_MAX,
  LOWER_THIRD_TITLE_MAX,
  highlightOffsetSeconds,
  normalizeHighlightLabel,
  normalizeLowerThirdLine,
  normalizeMonogramPosition,
  normalizeQrPosition,
  saveOverlaySettings,
} from '@/lib/live-studio-overlays';
import { getActivePanoodBroadcast } from '@/lib/panood-broadcast';
import { normalizeYouTubeWatchUrl } from '@/lib/panood-watch';
import { normalizeFacebookWatchUrl } from '@/lib/facebook-watch';

/**
 * Server actions for the Live Studio ROAM controller — the host-facing surface that
 * sets up the multiple channels (zones/cameras/venues) guests pick between.
 *
 * These are CONTROL-PLANE writes to live_studio_roam_zones only (label, venue,
 * featured, order). They do NOT touch the secret-bearing live_studio_roam_streams
 * table or the pool — YouTube broadcast provisioning is a separate, owner-OAuth-gated
 * step (lib/live-studio-roam-provision.ts). So a host can fully configure Roam and buy
 * it before any streaming credentials exist; the picker simply stays dark (empty
 * manifest) until provisioning mirrors live videoIds in.
 *
 * Auth: requireHostMembership asks `readMayRunLiveStudio`, the same question as the page. The writes then go through the
 * service client, and every one of them names its event.
 *
 * The whole surface is behind NEXT_PUBLIC_LIVE_STUDIO_ROAM_ENABLED; each action
 * re-checks the flag (defense-in-depth — a server action id ships in the client
 * bundle) and no-ops with a redirect back to Studio when the flag is off.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ⭐ WAVE 3 — THE PAYWALL MOVED (owner-locked 2026-07-25 · § 4d, SUPERSEDING the
 * Wave 1/2 gating that most of this file was written under).
 *
 * These actions are now HOST-GATED ONLY. Adding a camera, naming it, cutting
 * between channels on CH 1, placing the monogram / lower third and setting
 * guest-pick are all REHEARSAL: they write control-plane rows that no guest can
 * see, on the host's own phones, at their own rehearsal. Charging ₱3,000 before
 * they have ever felt that was the defect § 4d exists to fix.
 *
 * The paywall now sits at PUBLICATION — lib/live-studio-publish.ts, enforced in
 * mirrorRoamManifest (the only writer of the guest-visible multi-channel manifest)
 * and re-enforced on every public read in app/[slug]/_lib/loaders.ts. Nothing in
 * this file can publish anything, which is exactly why nothing in this file needs
 * an entitlement gate.
 *
 * The two exceptions, and they are principled: ⚡ markHighlight / deleteHighlight
 * keep requireLiveStudioOwned. A "moment" is an offset into a REAL broadcast, not a
 * rehearsal artifact, and Wave 2 shipped it as part of the paid unlock (§ 4b) —
 * § 4d moved the multi-cam gate, it did not make the paid extras free.
 * ══════════════════════════════════════════════════════════════════════════════
 */

// ⭐ WAVE 8: resolved through the shared helper, not a literal — the controller
// moved OUT of /dashboard to escape the shell chrome (§ 4g), and a hardcoded
// redirect target here would have quietly bounced every action back to the old,
// chrome'd URL. One source of truth: lib/live-studio-control.ts.
const SETUP_PATH = (eventId: string) => liveStudioControlPath(eventId);

/**
 * 🏠 A SWITCH FLIPPED ON HOME LANDS BACK ON HOME (owner 2026-10-23, the service widgets: the Live stream card grows in
 * place with the controller's own switches). The fixed word `home` from the form — never a path the form chooses —
 * sends the save back to the event's Home; anything else lands on the controller as always. A refusal still lands on
 * the controller, where its message is drawn.
 */
function landing(eventId: string, formData: FormData, query: string): string {
  if (formData.get('return_to') === 'home') {
    revalidatePath(`/dashboard/${eventId}`);
    return `/dashboard/${eventId}`;
  }
  return `${SETUP_PATH(eventId)}?${query}`;
}

// The Live Studio detail/buy surface — where a locked (free) host is bounced if
// they somehow POST a multi-camera action without owning LIVE_STUDIO.
/** L-01 (final check): a write that failed — or matched zero rows, which is how RLS refuses — lands on the
 *  controller with the failure banner, never with the success one. Never returns. */
function writeFailed(eventId: string): never {
  redirect(`${SETUP_PATH(eventId)}?write_error=1`);
}

const DETAIL_PATH = (eventId: string) =>
  `/dashboard/${eventId}/studio/live-studio-control`;

/**
 * THE ONE QUESTION. Every action below asks it first and then writes through the service client, always for this
 * event: the tables' own rules know the couple, not everybody the hosts let run the show, and a press that is offered
 * must also be kept.
 */
async function requireHostMembership(eventId: string): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  // A check that did not answer is a press that wasn't saved, said under it. Only a real "no" leaves the control room.
  if (!user && authReadFailed(authError)) throw new Error(PANOOD_REFUSAL.write);
  if (!user) redirect('/login');

  // WAVE 4: this was an inline copy of the moderator-OR-couple-OR-coordinator
  // check. It now delegates to the ONE definition (readMayRunLiveStudio) that the
  // controller PAGE also uses — the page reads camera seat rows through the
  // service-role client, so a page gate that could drift from this one is exactly
  // the hazard worth deleting.
  const may = await readMayRunLiveStudio(eventId, user.id);
  if (may === 'unread') throw new Error(PANOOD_REFUSAL.write);
  if (may === 'no') redirect('/dashboard');
}

/** Is this camera channel one of this event's? Asked before another is taken down for it. */
async function isZoneOfEvent(db: ReturnType<typeof createAdminClient>, eventId: string, zoneId: number): Promise<boolean> {
  const { data, error } = await db
    .from('live_studio_roam_zones')
    .select('id')
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .maybeSingle();
  if (error) console.error('[live-studio] channel read refused', error);
  return Boolean(data);
}

/**
 * The PAID gate — now used ONLY by the ⚡ highlight-moment actions.
 *
 * ⚠ WAVE 3 (§ 4d): this must NOT be re-added to the rehearsal / configuration
 * actions. It used to guard add / rename / delete / feature / cut / clear / overlay
 * / guest-pick, and moving it off those is the entire point of "rehearse free, pay
 * to broadcast". The publication paywall lives in lib/live-studio-publish.ts. If a
 * future action can make something GUEST-VISIBLE, gate it there — not here.
 *
 * A locked host is bounced to the detail/buy page rather than erroring.
 */
async function requireLiveStudioOwned(eventId: string): Promise<void> {
  // 🔑 The EVENT holds Live Studio, not the person who paid (owner 2026-10-02):
  // read through the one host-facing resolver, so a co-host is not bounced to the
  // buy page for an event that already owns it. A non-host is refused (null).
  const ent = await eventEntitlementClient(eventId).catch(() => null);
  const owned = ent ? await eventSkuActive(ent, eventId, LIVE_STUDIO_SKU) : false;
  if (!owned) redirect(DETAIL_PATH(eventId));
}

/** Add a new channel/zone. Enforces the per-event cap + label rule (pure helpers). */
export async function addRoamZone(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  const parsed = normalizeZoneInput({
    label: formData.get('label'),
    venueLabel: formData.get('venue_label'),
    isFeatured: formData.get('is_featured'),
  });
  if (!parsed.ok) {
    redirect(`${SETUP_PATH(eventId)}?zone_error=label`);
  }

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  // Read current zones (for cap + next index). Scoped to this event by name.
  const { data: existing } = await supabase
    .from('live_studio_roam_zones')
    .select('id, zone_index')
    .eq('event_id', eventId);
  const zones = (existing ?? []) as { id: number; zone_index: number }[];

  if (!canAddZone(zones.length)) {
    redirect(`${SETUP_PATH(eventId)}?zone_error=cap`);
  }

  const zoneIndex = computeNextZoneIndex(zones);

  // Only one featured zone at a time: if this one is featured, clear the rest first.
  if (parsed.value.isFeatured) {
    await supabase
      .from('live_studio_roam_zones')
      .update({ is_featured: false })
      .eq('event_id', eventId)
      .eq('is_featured', true);
  }

  const { data: inserted, error } = await supabase
    .from('live_studio_roam_zones')
    .insert({
      event_id: eventId,
      zone_index: zoneIndex,
      label: parsed.value.label,
      venue_label: parsed.value.venueLabel,
      is_featured: parsed.value.isFeatured,
      sort_order: zoneIndex,
      status: 'planned',
    })
    .select('id')
    .maybeSingle();
  if (error) {
    redirect(`${SETUP_PATH(eventId)}?zone_error=save`);
  }

  // ── WAVE 4: give the new channel its join QR straight away.
  //
  // A channel with no camera seat is exactly the gap Wave 4 closes: the grid used
  // to promise "scan QR · no login" while nothing on the page could produce a QR,
  // because `camera_operator_id` had no writers at all. Binding here means the
  // host names a channel and its QR is already sitting in "Manage your channels".
  //
  // Best-effort and non-fatal: the channel is what they asked for, and an unbound
  // one is honest ("Waiting for a camera") plus recoverable with one tap on
  // createChannelJoinLink. Never let this fail the add.
  const newZoneId = (inserted as { id: number } | null)?.id ?? null;
  if (newZoneId !== null) {
    try {
      await bindChannelCameraSeat(createAdminClient(), eventId, newZoneId);
    } catch {
      /* the channel exists; the QR can be created on demand */
    }
  }

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?zone_added=1`);
}

/** Delete a channel/zone by id (event-scoped by name). */
export async function deleteRoamZone(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  // WAVE 4: kill this channel's join link BEFORE the row goes.
  //
  // A deleted channel whose QR still works is a live credential in somebody's
  // pocket — scan it and you mint an anonymous session and claim a seat that now
  // feeds nothing. Read the binding first (the zone row is about to disappear),
  // revoke it, then delete.
  const { data: bound } = await supabase
    .from('live_studio_roam_zones')
    .select('camera_operator_id')
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .maybeSingle();
  const boundCameraId =
    (bound as { camera_operator_id: number | null } | null)?.camera_operator_id ?? null;

  const { data: deletedZones, error: deleteError } = await supabase
    .from('live_studio_roam_zones')
    .delete()
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .select('id');
  // The channel stays, so its camera link must stay too — revoke only after the row is really gone.
  if (deleteError || !deletedZones?.length) writeFailed(eventId);

  await revokeChannelCamera(createAdminClient(), eventId, boundCameraId);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?zone_deleted=1`);
}

/* ══════════════════════════════════════════════════════════════════════════════
   WAVE 4 — THE QR CAMERA-JOIN (Live_Studio_Unified_Spec § 4b/4c · migration
   20271003100000_live_studio_channel_camera_join.sql)

   These two actions are what make a purchased Live Watch usable at all: without
   them a host can create and name channels but NO PHONE CAN JOIN ONE
   (`live_studio_roam_zones.camera_operator_id` had zero writers anywhere).

   BOTH ARE HOST-GATED ONLY — deliberately NO requireLiveStudioOwned. Joining
   cameras and rehearsing with them is FREE (§ 4d "rehearse free, pay to
   broadcast"); the paywall is PUBLICATION and lives in lib/live-studio-publish.ts.
   Gating the join here would recreate the exact defect Wave 3 removed: asking
   ₱3,000 for an experience the couple has never felt.

   ADMIN CLIENT, AFTER requireHostMembership: `panood_camera_operators` RLS is
   `event_members.member_type IN ('couple','coordinator')`, which does not cover a
   MODERATOR — and moderators are legitimate hosts here. Same resolution the
   shipped /studio/panood/cameras page already uses: verify the caller, then use
   the service role for the seat rows.
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * Create a channel's join QR — allocate a camera seat and bind it to the channel.
 *
 * Used for a channel that has no seat yet: one created before Wave 4 shipped, or
 * one whose best-effort bind at add-time did not land. Refuses (rather than
 * re-mints) when a seat already exists, because minting a second token would
 * silently kill a QR the host may already have printed and handed to somebody.
 */
export async function createChannelJoinLink(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);

  const result = await bindChannelCameraSeat(createAdminClient(), eventId, zoneId).catch(
    () => ({ ok: false as const, reason: 'save_failed' as const }),
  );
  if (!result.ok && result.reason !== 'already_bound') {
    redirect(`${SETUP_PATH(eventId)}?camera_error=bind`);
  }

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?camera_link=ready`);
}

/**
 * Recycle a channel's camera — new QR, and whoever holds the old one is dropped.
 *
 * The host's remedy when the wrong person scanned, a phone died, or an operator
 * has to be swapped mid-reception. The old link stops working immediately (both
 * the claim RPC and the heartbeat resolve a token to a row, and the row no longer
 * carries it), and the channel honestly returns to "Waiting for a camera".
 */
export async function reissueChannelJoinLink(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);

  const ok = await reissueChannelCamera(createAdminClient(), eventId, zoneId).catch(() => false);
  if (!ok) redirect(`${SETUP_PATH(eventId)}?camera_error=reissue`);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?camera_link=reissued`);
}

/**
 * RENAME a channel in place — the ✎ on each camera tile (approved single-screen
 * controller, Wave 1). Channel names are the HOST'S OWN (owner 2026-07-25): the
 * text under each tile is theirs, and they must be able to fix it on the day
 * without leaving the one screen. Reuses the same pure normalizers as the add
 * form (one validation source of truth) and the same host + ownership gates as
 * every other control-plane write, so a free host cannot rename anything.
 */
export async function renameRoamZone(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  const label = normalizeZoneLabel(formData.get('label'));
  if (!label) {
    redirect(`${SETUP_PATH(eventId)}?zone_error=label`);
  }
  // Venue is optional: an empty field clears the grouping (normalize → null).
  const venueLabel = normalizeVenueLabel(formData.get('venue_label'));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { data: renamed, error } = await supabase
    .from('live_studio_roam_zones')
    .update({ label, venue_label: venueLabel })
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .select('id');
  if (error || !renamed?.length) {
    redirect(`${SETUP_PATH(eventId)}?zone_error=save`);
  }

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?zone_renamed=1`);
}

/**
 * CUT one camera to the directed **Main Stage** (unified Live Studio · 2026-07-25).
 * The switching half of the unified controller: one tap re-points the Main Stage
 * output at this zone. At most one zone per event is on Main Stage, so this clears
 * any prior cut first (two writes; the viewer's selectMainStageZone tolerates
 * zero-or-one main-stage and falls back to featured). Switching only — NO
 * server-side compositing. Control-plane write to live_studio_roam_zones only.
 */
export async function cutToMainStage(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  if (!(await isZoneOfEvent(supabase, eventId, zoneId))) writeFailed(eventId);
  // Clear the current cut, then set the chosen one. Two writes (Supabase JS has no
  // multi-statement txn); a transient partial state degrades to "no cut → featured"
  // rather than error (selectMainStageZone).
  const { error: offError } = await supabase
    .from('live_studio_roam_zones')
    .update({ is_main_stage: false })
    .eq('event_id', eventId)
    .eq('is_main_stage', true);
  if (offError) writeFailed(eventId);
  const { data: cutRows, error: cutError } = await supabase
    .from('live_studio_roam_zones')
    .update({ is_main_stage: true })
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .select('id');
  if (cutError || !cutRows?.length) {
    revalidatePath(SETUP_PATH(eventId));
    writeFailed(eventId);
  }

  revalidatePath(SETUP_PATH(eventId));
  redirect(landing(eventId, formData, 'main_stage_cut=1'));
}

/** Deactivate the Main Stage — clears any current cut (no camera on air). */
export async function clearMainStage(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { error: clearError } = await supabase
    .from('live_studio_roam_zones')
    .update({ is_main_stage: false })
    .eq('event_id', eventId)
    .eq('is_main_stage', true);
  if (clearError) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?main_stage_cleared=1`);
}

/** Mark one zone as the featured (default) camera — clears any prior featured. */
export async function setFeaturedRoamZone(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const zoneIdRaw = formData.get('zone_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const zoneId = typeof zoneIdRaw === 'string' ? Number(zoneIdRaw) : NaN;
  if (!Number.isFinite(zoneId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  if (!(await isZoneOfEvent(supabase, eventId, zoneId))) writeFailed(eventId);
  // Clear existing featured, then set the chosen one. Two writes (Supabase JS has
  // no multi-statement txn); the picker's selectFeaturedZone tolerates zero-or-one
  // featured, so a transient partial state degrades to "first live" rather than error.
  const { error: unfeatureError } = await supabase
    .from('live_studio_roam_zones')
    .update({ is_featured: false })
    .eq('event_id', eventId)
    .eq('is_featured', true);
  if (unfeatureError) writeFailed(eventId);
  const { data: featuredRows, error: featureError } = await supabase
    .from('live_studio_roam_zones')
    .update({ is_featured: true })
    .eq('event_id', eventId)
    .eq('id', zoneId)
    .select('id');
  if (featureError || !featuredRows?.length) {
    revalidatePath(SETUP_PATH(eventId));
    writeFailed(eventId);
  }

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?featured_set=1`);
}

/* ══════════════════════════════════════════════════════════════════════════════
   WAVE 2 — the ₱0 broadcast extras (owner-locked 2026-07-25 · § 4b)
   WAVE 3 — their gating RELOCATED (owner-locked 2026-07-25 · § 4d)

   GATING as it stands now:
     • Ⓜ monogram · ▬ lower third → host-gated ONLY. PLACING them is rehearsal
       (§ 4d lists "place/configure the monogram + lower third" as free); PUTTING
       THEM ON AIR is still paid, and that is enforced where it belongs —
       resolveOverlays() re-asks the entitlement on the program surface every
       render, so a free host's configured monogram simply is not drawn on air.
     • ⬛ event QR                 → host-gated ONLY (FREE, owner-locked § 4b)
     • guest-pick                 → host-gated ONLY. Setting the switch is
       rehearsal; it only MEANS anything against a published multi-channel
       manifest, and the publish gate already reduces a free event to one channel
       (lib/live-studio-publish.ts), so the switch is inert without the unlock
       rather than blocked before it.
     • ⚡ highlights               → requireLiveStudioOwned (PAID). A moment is an
       offset into a real broadcast, not a rehearsal artifact.

   The free tier's "POWERED BY SETNAYAN" lower third STILL has no action at all — it
   is derived from the entitlement in resolveOverlays(), never stored, so there is no
   request a free host could replay to remove it and no column to tamper with. That
   property is why letting a free host write `lower_third_*` is safe: their own text
   is stored and previewed, and the free branch of the resolver never consults it.
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * Ⓜ monogram overlay — on/off + which corner. FREE TO PLACE (§ 4d rehearsal);
 * only drawn ON AIR for a host who owns LIVE_STUDIO (resolveOverlays).
 */
export async function setMonogramOverlay(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  // `enabled` is the desired NEXT state, posted by the toggle; `position` is
  // optional so the corner picker can move the bug without touching on/off.
  const enabledRaw = formData.get('enabled');
  const positionRaw = formData.get('position');

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  const patch: Parameters<typeof saveOverlaySettings>[2] = {};
  if (typeof enabledRaw === 'string') patch.monogram_enabled = enabledRaw === 'true';
  if (typeof positionRaw === 'string') patch.monogram_position = normalizeMonogramPosition(positionRaw);
  if (Object.keys(patch).length === 0) redirect(SETUP_PATH(eventId));

  const ok = await saveOverlaySettings(supabase, eventId, patch);
  if (!ok) redirect(`${SETUP_PATH(eventId)}?overlay_error=save`);

  revalidatePath(SETUP_PATH(eventId));
  redirect(landing(eventId, formData, 'overlay_saved=monogram'));
}

/**
 * ▬ Lower third — on/off + the host's own two lines. FREE TO WRITE (§ 4d
 * rehearsal); only drawn ON AIR for a host who owns LIVE_STUDIO.
 *
 * A free host who types their own bar still broadcasts "POWERED BY SETNAYAN": the
 * free branch of resolveOverlays never reads these columns. Storing their text is
 * therefore not a hole — it is the rehearsal they are entitled to, and the thing
 * they buy is putting it on air.
 *
 * Text is normalized + length-capped by the shared pure helpers, so the bar cannot
 * be made to overflow the frame from the form.
 */
export async function setLowerThird(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  const enabledRaw = formData.get('enabled');
  const hasText = formData.has('title') || formData.has('subtitle');

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  const patch: Parameters<typeof saveOverlaySettings>[2] = {};
  if (typeof enabledRaw === 'string') patch.lower_third_enabled = enabledRaw === 'true';
  if (hasText) {
    patch.lower_third_title = normalizeLowerThirdLine(formData.get('title'), LOWER_THIRD_TITLE_MAX);
    patch.lower_third_subtitle = normalizeLowerThirdLine(
      formData.get('subtitle'),
      LOWER_THIRD_SUBTITLE_MAX,
    );
  }
  if (Object.keys(patch).length === 0) redirect(SETUP_PATH(eventId));

  const ok = await saveOverlaySettings(supabase, eventId, patch);
  if (!ok) redirect(`${SETUP_PATH(eventId)}?overlay_error=save`);

  revalidatePath(SETUP_PATH(eventId));
  redirect(landing(eventId, formData, 'overlay_saved=lower_third'));
}

/**
 * ⬛ Event-QR overlay — on/off + which corner. **FREE (owner-locked 2026-07-25.)**
 *
 * Host-gated only: there is deliberately NO requireLiveStudioOwned here. A
 * scan-to-join code on the broadcast pulls that wedding's guests into Setnayan, so
 * gating it would be charging for our own distribution.
 */
export async function setEventQrOverlay(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  const enabledRaw = formData.get('enabled');
  const positionRaw = formData.get('position');

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  const patch: Parameters<typeof saveOverlaySettings>[2] = {};
  if (typeof enabledRaw === 'string') patch.event_qr_enabled = enabledRaw === 'true';
  if (typeof positionRaw === 'string') patch.event_qr_position = normalizeQrPosition(positionRaw);
  if (Object.keys(patch).length === 0) redirect(SETUP_PATH(eventId));

  const ok = await saveOverlaySettings(supabase, eventId, patch);
  if (!ok) redirect(`${SETUP_PATH(eventId)}?overlay_error=save`);

  revalidatePath(SETUP_PATH(eventId));
  redirect(landing(eventId, formData, 'overlay_saved=event_qr'));
}

/**
 * GUEST-PICK — the real, optional switch (owner-locked "make it optional").
 * HOST-GATED, free to set (§ 4d lists "set guest-pick" as rehearsal).
 *
 * The public page honors it by OMISSION (lib/live-studio-roam.ts → applyGuestPick),
 * so flipping this off actually removes the other channels' video ids from what the
 * viewer is sent — it is not a hidden picker.
 *
 * Free to SET, inert without the unlock: the publish gate reduces a free event's
 * manifest to the single on-air channel BEFORE applyGuestPick runs, so "guests may
 * pick" has nothing to pick between. That composition is why this needed no
 * entitlement gate of its own — one enforcement point, not two that can disagree.
 */
export async function setGuestPick(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const enabledRaw = formData.get('enabled');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  if (typeof enabledRaw !== 'string') redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();

  const { data: picked, error } = await supabase
    .from('events')
    .update({ live_studio_guest_pick_enabled: enabledRaw === 'true' })
    .eq('event_id', eventId)
    .select('event_id');
  if (error || !picked?.length) redirect(`${SETUP_PATH(eventId)}?overlay_error=save`);

  revalidatePath(SETUP_PATH(eventId));
  // The public event page reads this column — re-render it so the change is live.
  revalidatePath('/[slug]', 'page');
  redirect(landing(eventId, formData, `guest_pick=${enabledRaw === 'true' ? 'on' : 'off'}`));
}

/**
 * ⚡ Mark a highlight MOMENT. PAID, and only while a broadcast is actually on air.
 *
 * Pure metadata: one row carrying when it happened, how far into the broadcast, and
 * a SNAPSHOT of which channel was on Channel 1. No video is read, cut, re-encoded or
 * stored — which is exactly why this is real today and costs ₱0.
 *
 * The off-air rejection is not defensive noise: an offset is measured from
 * `went_live_at`, so a moment marked off air could never become a chapter. Refusing
 * beats persisting a row that can only ever be a lie.
 */
export async function markHighlight(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);
  await requireLiveStudioOwned(eventId);
  const supabase = createAdminClient();
  const user = await getCurrentUser();

  // Server-resolved liveness — never trust a posted "isLive".
  let broadcast: Awaited<ReturnType<typeof getActivePanoodBroadcast>> = null;
  try {
    broadcast = await getActivePanoodBroadcast(eventId);
  } catch {
    broadcast = null;
  }
  if (!broadcast) redirect(`${SETUP_PATH(eventId)}?highlight_error=offair`);

  // Snapshot the on-air channel in the host's own words. Denormalized on purpose:
  // renaming or deleting the camera later must not rewrite what happened.
  const { data: onAir } = await supabase
    .from('live_studio_roam_zones')
    .select('zone_index, label')
    .eq('event_id', eventId)
    .eq('is_main_stage', true)
    .maybeSingle();
  const zone = (onAir ?? null) as { zone_index: number; label: string } | null;

  const markedAt = new Date();
  const { error } = await supabase.from('live_studio_highlights').insert({
    event_id: eventId,
    marked_at: markedAt.toISOString(),
    offset_seconds: highlightOffsetSeconds(markedAt, broadcast.went_live_at ?? null),
    channel: zone ? channelForZoneIndex(zone.zone_index) : null,
    channel_label: zone?.label ?? null,
    label: normalizeHighlightLabel(formData.get('label')),
    created_by: user?.id ?? null,
  });
  if (error) redirect(`${SETUP_PATH(eventId)}?highlight_error=save`);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?highlight=marked`);
}

/** Remove a mis-tapped moment. PAID (same gate as marking one). */
export async function deleteHighlight(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const idRaw = formData.get('highlight_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  const highlightId = typeof idRaw === 'string' ? Number(idRaw) : NaN;
  if (!Number.isFinite(highlightId)) redirect(SETUP_PATH(eventId));

  await requireHostMembership(eventId);
  await requireLiveStudioOwned(eventId);
  const supabase = createAdminClient();
  const { data: removedMoments, error: removeError } = await supabase
    .from('live_studio_highlights')
    .delete()
    .eq('event_id', eventId)
    .eq('id', highlightId)
    .select('id');
  if (removeError || !removedMoments?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?highlight=removed`);
}

/* -------------------------------------------------------------------------- */
/*  FREE single-camera livestream — watch link (NOT LIVE_STUDIO-gated)         */
/* -------------------------------------------------------------------------- */
//
// The unified controller hosts the free single-camera livestream too. These two
// actions mirror the panood/setup watch-url actions (same DB column, same
// normalizer) but redirect back to THIS controller so the single-screen flow
// never bounces to the old panood route. They are host-gated only — the free
// single-cam livestream is available to every host, so there is NO
// requireLiveStudioOwned() here (that gate is for the multi-camera extras above).

/** Save the couple's YouTube watch link (free single-cam). Host-gated, not paid. */
export async function saveControlWatchUrl(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const urlRaw = formData.get('watch_url');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  if (typeof urlRaw !== 'string') return;

  const normalized = normalizeYouTubeWatchUrl(urlRaw);
  if (!normalized) {
    redirect(`${SETUP_PATH(eventId)}?watch_url_error=1`);
  }

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { data: savedRows, error: saveError } = await supabase
    .from('events')
    .update({ panood_watch_url: normalized })
    .eq('event_id', eventId)
    .select('event_id');
  if (saveError || !savedRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(`${SETUP_PATH(eventId)}?watch_url_saved=1`);
}

/* ══════════════════════════════════════════════════════════════════════════════
   🎞 EVERY FILM OF THEIR DAY — the couple attaches their own videos to the event
   ══════════════════════════════════════════════════════════════════════════════

   The ₱2,500 LIVE_STUDIO description promises "unlimited video-link uploads"
   (migration 20271194920190). Nothing let a COUPLE do it until now — the existing
   `video-links-editor.tsx` is vendor-dashboard only, for vendor microsites.

   ⚠ HOST-GATED, NOT PAID — deliberately, and it is not an oversight.
   Owner ruling 2026-09-02: attaching links is FREE and belongs with Story Maker,
   which is free. LIVE_STUDIO names it because ONE UNLOCK COVERS EVERYTHING, not
   because it gates it. There is no `requireLiveStudioOwned()` here for the same
   reason the free single-cam watch-link actions above do not carry one — and
   putting one here would mean a couple's own prenup film disappearing from their
   own story the day an entitlement lapsed.
   ══════════════════════════════════════════════════════════════════════════════ */

/** Attach a YouTube or Vimeo link to the event. Host-gated, free. */
export async function addEventFilm(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;

  const link = typeof formData.get('film_url') === 'string' ? (formData.get('film_url') as string) : '';
  const label = typeof formData.get('film_label') === 'string' ? (formData.get('film_label') as string) : '';

  // Parsed BEFORE the membership read: an unparseable link is not an authorization
  // question, and bouncing it early keeps a bad paste from costing a round trip.
  const row = filmInsertFromLink(link, label);
  if (!row) redirect(`${SETUP_PATH(eventId)}?film_error=1`);

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const user = await getCurrentUser();

  // upsert, not insert: the UNIQUE (event_id, provider, video_id) means pasting the
  // same film twice is a no-op rather than a duplicate-key error the couple sees as
  // "something went wrong" for an action that was, in their terms, already done.
  const { error } = await supabase
    .from('event_films')
    .upsert({ event_id: eventId, ...row!, added_by: user?.id ?? null },
            { onConflict: 'event_id,provider,video_id' });
  if (error) {
    console.error('[live-studio] attach film refused', error);
    redirect(`${SETUP_PATH(eventId)}?film_error=1`);
  }

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(`${SETUP_PATH(eventId)}?film_saved=1`);
}

/** Detach a film. Host-gated, free. */
export async function removeEventFilm(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const idRaw = formData.get('film_id');
  if (typeof eventIdRaw !== 'string' || !eventIdRaw) return;
  if (typeof idRaw !== 'string' || !/^\d+$/.test(idRaw)) return;
  const eventId = eventIdRaw;

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  // .eq('event_id') as well as the id: a delete keyed on
  // an id alone would depend on that policy being the only thing standing between one
  // event and another's row.
  const { data: removedFilms, error: filmError } = await supabase
    .from('event_films')
    .delete()
    .eq('id', Number(idRaw))
    .eq('event_id', eventId)
    .select('id');
  if (filmError || !removedFilms?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(SETUP_PATH(eventId));
}

/** Clear the saved watch link (free single-cam). Host-gated, not paid. */
export async function clearControlWatchUrl(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { data: clearedRows, error: clearError } = await supabase
    .from('events')
    .update({ panood_watch_url: null })
    .eq('event_id', eventId)
    .select('event_id');
  if (clearError || !clearedRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(SETUP_PATH(eventId));
}

/* -------------------------------------------------------------------------- */
/*  DUAL-STREAM — the simultaneous Facebook link (also FREE, also host-gated)  */
/* -------------------------------------------------------------------------- */
//
// Owner-approved 2026-07-26. The couple's encoder pushes the same program output
// to a second RTMP destination (obs-multi-rtmp); Setnayan just stores the public
// watch link so the event page can offer both doors. Mirrors the two actions
// above exactly — same host gate, same normalize-or-reject posture, its own
// column so clearing one never clears the other. No requireLiveStudioOwned():
// like the single-cam watch link, this is free for every host.

/** Save the couple's Facebook Live link (free, dual-stream). Host-gated. */
export async function saveControlFacebookUrl(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  const urlRaw = formData.get('facebook_url');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));
  if (typeof urlRaw !== 'string') return;

  const normalized = normalizeFacebookWatchUrl(urlRaw);
  if (!normalized) {
    redirect(`${SETUP_PATH(eventId)}?facebook_url_error=1`);
  }

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { data: fbRows, error: fbError } = await supabase
    .from('events')
    .update({ panood_watch_url_facebook: normalized })
    .eq('event_id', eventId)
    .select('event_id');
  if (fbError || !fbRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(`${SETUP_PATH(eventId)}?facebook_url_saved=1`);
}

/** Clear the saved Facebook Live link. Host-gated, not paid. */
export async function clearControlFacebookUrl(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);
  const supabase = createAdminClient();
  const { data: fbRows, error: fbError } = await supabase
    .from('events')
    .update({ panood_watch_url_facebook: null })
    .eq('event_id', eventId)
    .select('event_id');
  if (fbError || !fbRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath('/[slug]', 'page');
  redirect(SETUP_PATH(eventId));
}

/* -------------------------------------------------------------------------- */
/*  BY-HAND ON AIR — the red light for a host who streams themselves           */
/* -------------------------------------------------------------------------- */
//
// Until Setnayan's own YouTube channel exists and its app review clears, one-tap
// go-live cannot work for anyone, and the controller's own copy sends the host to
// "start your broadcast on YouTube, then paste the watch link". That route wrote a
// URL and nothing else, so the host got no red tally and — worse — no ⚡ Moment
// button, a control they PAID for. These two actions are the missing switch.
//
// ⚠ SERVICE ROLE, deliberately. events.panood_manual_on_air_at carries NO column
// grant (see migration 20271137667349): the instant bounds the paid multi-cam
// never-interrupt rule, so a browser that could write it could backdate itself into
// free multi-cam. The host check below IS the authorization boundary, exactly as it
// is for the seat reads on the controller page. The DB trigger stamps now()
// regardless of what is sent, so neither of these actions is trusted with the value
// either — they name the column, never the number.

/** Say "we are on air" for a stream the host started themselves. Host-gated, free. */
export async function setControlManualAir(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);

  // The value sent here is IGNORED by the trigger, which stamps now(). Sending an
  // ISO string rather than a literal keeps this readable; sending the wrong one
  // cannot matter, and that is the point of putting the stamp in the database.
  const admin = createAdminClient();
  const { data: airRows, error: airError } = await admin
    .from('events')
    .update({ panood_manual_on_air_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .select('event_id');
  if (airError || !airRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?on_air=1`);
}

/** Say "we are off air" again. Always permitted — leaving is never gated. */
export async function clearControlManualAir(formData: FormData): Promise<void> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) return;
  const eventId = eventIdRaw;
  if (!liveStudioRoamEnabled()) redirect(studioHubHref(eventId));

  await requireHostMembership(eventId);

  const admin = createAdminClient();
  const { data: offRows, error: offError } = await admin
    .from('events')
    .update({ panood_manual_on_air_at: null })
    .eq('event_id', eventId)
    .select('event_id');
  if (offError || !offRows?.length) writeFailed(eventId);

  revalidatePath(SETUP_PATH(eventId));
  redirect(`${SETUP_PATH(eventId)}?on_air=0`);
}

/**
 * Clear the by-hand on-air flag from the TRANSPORT row's "End" button — same write
 * as `clearControlManualAir` above, but called directly (no `<form>`/`FormData`,
 * no redirect) because `TransportRow` drives it through the same JS transition it
 * uses for `endPanoodBroadcast`.
 *
 * ⚠ DEFECT this exists to fix: `TransportRow` shows one red button whenever
 * `isLive` is true, whatever route put the event on air, and it used to always call
 * `endPanoodBroadcast` — which closes a `panood_broadcasts` row that a manual-only
 * host never has, and along the way clears `events.panood_watch_url`, the watch
 * link that host pasted themselves. `panood_manual_on_air_at` — the thing actually
 * making them read as live — was never touched, so the button's own claim of
 * "ended" was false: the control stayed on air. See `endOnAirTarget` in
 * lib/live-studio-manual-air.ts for which route a given `isLive` source must use.
 */
export async function endManualOnAir(eventId: string): Promise<{ ok: true } | { error: string }> {
  if (!liveStudioRoamEnabled()) return { error: 'Live Watch is not available for this event.' };

  await requireHostMembership(eventId);

  const admin = createAdminClient();
  const { data: offRows, error: offError } = await admin
    .from('events')
    .update({ panood_manual_on_air_at: null })
    .eq('event_id', eventId)
    .select('event_id');
  // L-01 (final check): the on-air light stays on when this write fails — say so instead of "ended".
  if (offError || !offRows?.length) {
    return { error: 'Couldn’t turn off the on-air light. You may still read as live — please try again.' };
  }

  revalidatePath(SETUP_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}`); // 🏠 Home's Live stream card says on/off air — one render, from the answer
  return { ok: true };
}
