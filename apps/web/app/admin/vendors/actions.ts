'use server';

import { AdminAreaRefusal, requireAdminCan } from '@/lib/admin/can.server';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { parsePhPhone } from '@/lib/ph-phone';
import { VENDOR_TIER_SETTABLE, TIER_LABEL, asVendorTier } from '@/lib/vendor-tier-caps';
import {
  NO_OFFER,
  hasOffer,
  offerPill,
  offerResultLine,
  offerUntilInstant,
  offerFromInvite,
  parsePersonalInviteOffer,
  personalInviteMessage,
  type PersonalInviteOffer,
} from '@/lib/personal-invite-offer';
import {
  ADMIN_INVITE_AUDIT,
  ADMIN_INVITE_TTL_DAYS,
  EVENT_REF_BAD,
  EVENT_REF_NOT_FOUND,
  adminInviteStatus,
  canResend,
  parseAdminInviteContact,
  parseEventRef,
} from '@/lib/admin-vendor-invites';
import type { StoredInviteStatus } from '@/lib/supplier-invite-status';
import { personalInviteCardSvg } from '@/lib/personal-invite-card';
import { displayServiceLabel } from '@/lib/vendors';
import { readPersonalInvitePlanPrices as readPlanPrices } from '@/lib/personal-invite-prices.server';
import { getLaunchOffer } from '@/lib/launch-offer.server';
import { SHOP_NAME_MAX, SHOP_NAME_TOO_LONG } from '@/lib/business-slug';
import { formatLaunchCap, launchOfferIsOpen } from '@/lib/launch-offer';
import {
  VENDOR_PHOTO_CHALLENGE_SKU_CODE,
  nextPhotoChallengeExpiry,
  fetchVendorPhotoChallengePricePhp,
  VENDOR_PHOTO_CHALLENGE_FALLBACK_PHP,
} from '@/lib/vendor-photo-challenge';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { sendSetnayanShopGift } from '@/lib/setnayan-shop-gift.server';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    throw new Error('Forbidden');
  }
  return { adminUserId: user.id };
}

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com'
).replace(/\/$/, '');

function generateClaimToken(): string {
  // 32 bytes → base64url ≈ 43 chars. Sufficient entropy (>=256 bits) so
  // the token IS the access gate (matches the couple-side invite pattern
  // from lib/vendor-invite-actions.ts).
  return randomBytes(32).toString('base64url');
}

export type AdminInviteResult =
  | {
      status: 'ok';
      inviteId: string;
      claimUrl: string;
      /** The personal invite (owner 2026-10-23): the shop's name, what was offered, the card and the message. */
      businessName: string;
      offer: PersonalInviteOffer;
      /** "Pro, free until 31 Jan 2027 — written when they claim.", or null with no offer. */
      offerLine: string | null;
      /** The invite card as one SVG — drawn on screen and saved by "Download the card". */
      cardSvg: string;
      /** The message to send, as text the admin copies (no automated send — owner 2026-05-21). */
      message: string;
      /** When the link stops working (ISO): 90 days from its making or its last resend. */
      expiresAt: string;
    }
  | { status: 'duplicate_pending' }
  | { status: 'error'; message: string };

/**
 * The link, the card (with its QR) and the message for one admin invite — the ONE builder the new invite, the resend
 * and the list's "Card & QR" all answer with, so the three can never draw a different card for the same link.
 */
async function adminInviteResult(inv: {
  invite_id: string;
  claim_token: string;
  business_name: string;
  service_category: string | null;
  expires_at: string;
  offer_tier?: string | null;
  offer_until?: string | null;
  offer_photo_allowance?: number | null;
}): Promise<Extract<AdminInviteResult, { status: 'ok' }>> {
  const offer = offerFromInvite(inv);
  const claimUrl = `${SITE_URL}/vendor/claim/${inv.claim_token}`;
  const [prices, launch] = await Promise.all([readPlanPrices(), getLaunchOffer()]);
  return {
    status: 'ok',
    inviteId: inv.invite_id,
    claimUrl,
    businessName: inv.business_name,
    offer: hasOffer(offer) ? offer : NO_OFFER,
    offerLine: offerResultLine(offer),
    cardSvg: personalInviteCardSvg({
      businessName: inv.business_name,
      categoryLabel: inv.service_category ? displayServiceLabel(inv.service_category) : null,
      claimUrl,
      pill: offerPill(offer),
    }),
    message: personalInviteMessage({
      businessName: inv.business_name,
      offer,
      prices,
      // Said only while the launch offer runs — never from a default (a null read says nothing).
      launchCapWords: launch && launchOfferIsOpen(launch, Date.now()) && launch.cap ? formatLaunchCap(launch.cap) : null,
      claimUrl,
    }),
    expiresAt: inv.expires_at,
  };
}

/** The columns `adminInviteResult` needs, read back for a resend or a card. */
const ADMIN_INVITE_RESULT_COLUMNS: string =
  'invite_id, claim_token, business_name, service_category, expires_at, status, sent_at, first_opened_at, offer_tier, offer_until, offer_photo_allowance, email, contact_phone, event_id';

/** One admin audit line for an invite; a refused write is logged, never thrown (the invite itself already stands). */
async function auditAdminInvite(
  admin: ReturnType<typeof createAdminClient>,
  action: (typeof ADMIN_INVITE_AUDIT)[keyof typeof ADMIN_INVITE_AUDIT],
  inviteId: string,
  adminUserId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const { error } = await admin.from('admin_audit_log').insert({
    action,
    target_table: 'vendor_invites',
    target_id: inviteId,
    actor_user_id: adminUserId,
    metadata,
  });
  if (error) console.error(`[${action}] audit log insert failed`, error.message);
}

/**
 * Create an admin-initiated supplier invite (2026-05-21; email optional since 13 Dec 2026). The supplier gets the
 * claim URL out-of-band (the admin copies it, shows the QR, or sends the message) and lands on the existing
 * /vendor/claim/[token] flow. On claim, `claim_ready_the_invited_shop` hands them the staged shop — or folds it into
 * the shop they already run. Admin only (`requireAdmin`); a plan gift also asks Plans · Escalated. Every invite is one
 * `vendor_invite_created` audit line.
 *
 * Only the business name is required. Email, mobile and event are each optional (owner GO 13 Dec 2026).
 */
export async function createAdminVendorInvite(
  formData: FormData,
): Promise<AdminInviteResult> {
  const { adminUserId } = await requireAdmin();
  // 📋 The list's two acts on an invite that already exists ride this one action (the server-action budget is folded,
  // never raised): `act=resend` renews the link, `act=card` only reads it. Both after the same admin check.
  const act = String(formData.get('act') ?? '');
  if (act === 'resend') return resendAdminVendorInvite(String(formData.get('invite_id') ?? ''), adminUserId);
  if (act === 'card') return adminVendorInviteCard(String(formData.get('invite_id') ?? ''));

  const rawBusinessName = String(formData.get('business_name') ?? '').trim();
  const rawServiceCategory = String(formData.get('service_category') ?? '').trim();
  const contact = parseAdminInviteContact(String(formData.get('email') ?? ''), String(formData.get('phone') ?? ''));
  const eventRef = parseEventRef(String(formData.get('event_ref') ?? ''));

  if (rawBusinessName.length === 0) {
    return { status: 'error', message: 'Add the business name.' };
  }
  // 📏 50 AT MOST (owner 2026-11-06): this name is staged straight onto the shop row below.
  if (rawBusinessName.length > SHOP_NAME_MAX) {
    return { status: 'error', message: SHOP_NAME_TOO_LONG };
  }
  if (!contact.ok) return { status: 'error', message: contact.message };
  if (eventRef.kind === 'bad') return { status: 'error', message: EVENT_REF_BAD };

  // 🎁 THE OFFER (owner 2026-10-23, prototype supplier_personal_invite_2026-10-23 frame A2): a plan free until a
  // day, and optionally 100 portfolio photos to keep. Written on the invite, applied when the supplier claims
  // (`claim_ready_the_invited_shop`) — an unclaimed invite grants nothing.
  const parsedOffer = parsePersonalInviteOffer(
    {
      tier: formData.get('offer_tier') as string | null,
      until: formData.get('offer_until') as string | null,
      photos: formData.get('offer_photos') as string | null,
    },
    new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10),
  );
  if (!parsedOffer.ok) return { status: 'error', message: parsedOffer.message };
  const offer = parsedOffer.offer;
  // A8·D-4: an invite that carries a free paid plan is the same act as
  // setVendorTier, so it asks the same gate (Plans · Escalated) before anything
  // is written. A plain invite (no plan) stays an "is admin" act.
  if (offer.tier) {
    try {
      await requireAdminCan('plans', 'escalated');
    } catch (err) {
      if (err instanceof AdminAreaRefusal) return { status: 'error', message: err.message };
      throw err;
    }
  }

  const admin = createAdminClient();

  // The event, when one was named: found by its Setnayan ID (or id), never guessed. A refused read says so.
  type InviteEvent = { event_id: string; public_id: string | null; display_name: string | null };
  let event: InviteEvent | null = null;
  if (eventRef.kind !== 'none') {
    const { data: ev, error: evErr } = await admin
      .from('events')
      .select('event_id, public_id, display_name')
      .eq(eventRef.kind, eventRef.value)
      .maybeSingle();
    if (evErr) return { status: 'error', message: 'Couldn’t check that event just now. Nothing was made — try again.' };
    if (!ev) return { status: 'error', message: EVENT_REF_NOT_FOUND };
    event = ev as InviteEvent;
  }

  // The partial unique index on (LOWER(email)) WHERE status='pending' AND
  // source='admin' enforces one-live-admin-invite-per-email at the DB
  // level. Check up-front so we can return a clean error rather than
  // surfacing a Postgres duplicate-key message. An invite with no email has
  // nothing to collide on.
  if (contact.email) {
    const { data: existing, error: existingErr } = await admin
      .from('vendor_invites')
      .select('invite_id')
      .ilike('email', contact.email)
      .eq('source', 'admin')
      .eq('status', 'pending')
      .maybeSingle();
    if (existingErr) return { status: 'error', message: 'Couldn’t check for an earlier invite. Nothing was made — try again.' };
    if (existing) return { status: 'duplicate_pending' };
  }

  // ──────────────────────────────────────────────────────────────────
  // 2026-05-21 admin-owned-unclaimed model: pre-create the
  // vendor_profiles row NOW (user_id=NULL, created_by_admin set) so
  // the admin can edit it from /admin/vendors/[id]/edit before the
  // vendor claims. On claim, `claim_ready_the_invited_shop` hands it
  // over, or folds it into the shop the claimant already runs.
  // ──────────────────────────────────────────────────────────────────
  const services =
    rawServiceCategory.length > 0 ? [rawServiceCategory] : [];

  const { data: stagedProfile, error: profileErr } = await admin
    .from('vendor_profiles')
    .insert({
      user_id: null,
      created_by_admin_user_id: adminUserId,
      business_name: rawBusinessName,
      contact_email: contact.email,
      contact_phone: contact.phone,
      services,
      is_published: false,
      // 🔒 Owner 2026-07-27 — an admin-STAGED vendor (no user_id yet, invited
      // but unclaimed) is by definition not ready, so it rests in `hidden`.
      public_visibility: 'hidden',
    })
    .select('vendor_profile_id')
    .single();
  if (profileErr || !stagedProfile) {
    return {
      status: 'error',
      message: profileErr?.message ?? 'Could not stage supplier profile.',
    };
  }

  const claimToken = generateClaimToken();
  const sentAt = new Date();
  const expiresAt = new Date(sentAt);
  expiresAt.setDate(expiresAt.getDate() + ADMIN_INVITE_TTL_DAYS);

  const { data: inserted, error } = await admin
    .from('vendor_invites')
    .insert({
      vendor_id: null,
      invited_by_user_id: adminUserId,
      email: contact.email,
      contact_phone: contact.phone,
      event_id: event?.event_id ?? null,
      business_name: rawBusinessName,
      service_category: rawServiceCategory.length > 0 ? rawServiceCategory : null,
      claim_token: claimToken,
      status: 'pending',
      source: 'admin',
      sent_at: sentAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      // Pre-link the invite to the staged profile so the finalize page
      // knows which profile to transfer ownership of on claim.
      claimed_vendor_profile_id: stagedProfile.vendor_profile_id,
      ...(hasOffer(offer)
        ? {
            offer_tier: offer.tier,
            offer_until: offer.untilDay ? offerUntilInstant(offer.untilDay) : null,
            offer_photo_allowance: offer.photos,
          }
        : {}),
    })
    .select(ADMIN_INVITE_RESULT_COLUMNS)
    .single();

  if (error || !inserted) {
    // Roll back the staged profile so we don't leave an orphan.
    await admin
      .from('vendor_profiles')
      .delete()
      .eq('vendor_profile_id', stagedProfile.vendor_profile_id);
    return { status: 'error', message: error?.message ?? 'Insert failed' };
  }

  await auditAdminInvite(admin, ADMIN_INVITE_AUDIT.created, (inserted as unknown as { invite_id: string }).invite_id, adminUserId, {
    business_name: rawBusinessName,
    service_category: rawServiceCategory || null,
    has_email: contact.email !== null,
    has_phone: contact.phone !== null,
    event_id: event?.event_id ?? null,
    event_public_id: event?.public_id ?? null,
    offer_tier: offer.tier,
    vendor_profile_id: stagedProfile.vendor_profile_id,
  });

  revalidateShopPage(stagedProfile.vendor_profile_id);
  revalidatePath('/admin/vendors');
  revalidatePath('/admin/accounts');
  return adminInviteResult(inserted as unknown as Parameters<typeof adminInviteResult>[0]);
}

/** One admin invite, read back for a resend or its card. */
async function readOneAdminInvite(admin: ReturnType<typeof createAdminClient>, inviteId: string) {
  return admin
    .from('vendor_invites')
    .select(ADMIN_INVITE_RESULT_COLUMNS)
    .eq('invite_id', inviteId)
    .eq('source', 'admin')
    .maybeSingle();
}

/**
 * Resend an admin invite (owner GO 13 Dec 2026): the same link, open for another 90 days from now, answered with its
 * link, card (QR) and message to send again. Setnayan sends nothing by itself (owner 2026-05-21). Only a link still
 * waiting — sent, opened, or run out — can be resent; a joined, declined or revoked one cannot. One
 * `vendor_invite_resent` audit line. Reached only through `createAdminVendorInvite` (`act=resend`), after its
 * `requireAdmin`.
 */
async function resendAdminVendorInvite(inviteId: string, adminUserId: string): Promise<AdminInviteResult> {
  const id = String(inviteId ?? '').trim();
  if (!id) return { status: 'error', message: 'That invite could not be found.' };

  const admin = createAdminClient();
  const { data: inv, error: readErr } = await readOneAdminInvite(admin, id);
  if (readErr) return { status: 'error', message: 'Couldn’t read that invite just now. Nothing changed — try again.' };
  if (!inv) return { status: 'error', message: 'That invite could not be found.' };
  const row = inv as unknown as {
    status: StoredInviteStatus;
    sent_at: string | null;
    expires_at: string;
    first_opened_at: string | null;
  };
  const was = adminInviteStatus(
    { status: row.status, sentAt: row.sent_at, expiresAt: row.expires_at, openedAt: row.first_opened_at },
    Date.now(),
  );
  if (!canResend(was.key)) {
    return { status: 'error', message: `This invite can’t be resent: ${was.word.toLowerCase()}.` };
  }

  const sentAt = new Date();
  const expiresAt = new Date(sentAt);
  expiresAt.setDate(expiresAt.getDate() + ADMIN_INVITE_TTL_DAYS);
  // A link the claim page already flipped to 'expired' comes back to 'pending' for its new term.
  const { data: updated, error: updErr } = await admin
    .from('vendor_invites')
    .update({ status: 'pending', sent_at: sentAt.toISOString(), expires_at: expiresAt.toISOString() })
    .eq('invite_id', id)
    .eq('source', 'admin')
    .in('status', ['pending', 'expired'])
    .select(ADMIN_INVITE_RESULT_COLUMNS)
    .maybeSingle();
  if (updErr) return { status: 'error', message: 'Couldn’t resend it just now. Nothing changed — try again.' };
  if (!updated) return { status: 'error', message: 'This invite changed while you were looking. Refresh and try again.' };

  await auditAdminInvite(admin, ADMIN_INVITE_AUDIT.resent, id, adminUserId, {
    was: was.key,
    from_expires_at: row.expires_at,
    to_expires_at: expiresAt.toISOString(),
  });

  revalidatePath('/admin/vendors');
  revalidatePath('/admin/accounts');
  return adminInviteResult(updated as unknown as Parameters<typeof adminInviteResult>[0]);
}

/**
 * The card for one admin invite — its link, QR card and message — without changing anything (the list's "Card & QR").
 * Read only, so it writes no audit line. A link that can no longer be used shows no card. Reached only through
 * `createAdminVendorInvite` (`act=card`), after its `requireAdmin`.
 */
async function adminVendorInviteCard(inviteId: string): Promise<AdminInviteResult> {
  const id = String(inviteId ?? '').trim();
  if (!id) return { status: 'error', message: 'That invite could not be found.' };
  const admin = createAdminClient();
  const { data: inv, error } = await readOneAdminInvite(admin, id);
  if (error) return { status: 'error', message: 'Couldn’t read that invite just now. Try again.' };
  if (!inv) return { status: 'error', message: 'That invite could not be found.' };
  const row = inv as unknown as {
    status: StoredInviteStatus;
    sent_at: string | null;
    expires_at: string;
    first_opened_at: string | null;
  };
  const now = adminInviteStatus(
    { status: row.status, sentAt: row.sent_at, expiresAt: row.expires_at, openedAt: row.first_opened_at },
    Date.now(),
  );
  if (now.key !== 'sent' && now.key !== 'opened') {
    return { status: 'error', message: `No card: this invite is ${now.word.toLowerCase()}.` };
  }
  return adminInviteResult(inv as unknown as Parameters<typeof adminInviteResult>[0]);
}


/**
 * Revoke a pending admin-source vendor invite. The linked vendor_profiles
 * row gets deleted along with it — admins create both atomically in
 * `createAdminVendorInvite`, so revoke should clean up both. Preserves
 * the invite row for audit (status='revoked', revoked_at set).
 *
 * Skipped if the invite has already been claimed — a claimed row is
 * tied to a real vendor account that should not be touched here.
 */
export async function revokeAdminVendorInvite(formData: FormData) {
  await requireAdmin();
  const inviteId = String(formData.get('invite_id') ?? '').trim();
  if (!inviteId) throw new Error('Invalid invite_id');

  const admin = createAdminClient();

  // Load the invite first so we know which staged profile to clean up.
  const { data: invite } = await admin
    .from('vendor_invites')
    .select('invite_id, status, claimed_vendor_profile_id')
    .eq('invite_id', inviteId)
    .eq('source', 'admin')
    .maybeSingle();
  if (!invite) throw new Error('Invite not found');
  if (invite.status !== 'pending') {
    // Already claimed / declined / expired / revoked — nothing to do.
    return;
  }

  if (invite.claimed_vendor_profile_id) {
    // Delete the staged unclaimed vendor_profiles row. Only delete if
    // user_id is still NULL (unclaimed) — defensive guard against a
    // race where the vendor claims between read and write.
    await admin
      .from('vendor_profiles')
      .delete()
      .eq('vendor_profile_id', invite.claimed_vendor_profile_id)
      .is('user_id', null);
  }

  const { error } = await admin
    .from('vendor_invites')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('invite_id', inviteId);
  if (error) throw new Error(error.message);

  revalidateShopPage(invite.claimed_vendor_profile_id);
  revalidatePath('/admin/vendors');
}

/**
 * Admin-side save for an unclaimed vendor_profiles row. Updates only the
 * "bare essentials" the admin form exposes; portfolio, compat tags, and
 * other vendor-side niceties stay for the vendor to fill in post-claim.
 *
 * Geocoding fires the same way it does on the vendor side: if hq_address
 * (or location_city as fallback) is present, we round-trip Nominatim and
 * stamp hq_latitude/longitude.
 *
 * RLS protects this from non-admins; we also re-check user_id IS NULL
 * server-side so a race between admin save + vendor claim doesn't let an
 * admin overwrite a freshly-claimed profile.
 */
export async function saveUnclaimedVendorProfile(formData: FormData) {
  await requireAdmin();
  const vendorProfileId = String(formData.get('vendor_profile_id') ?? '').trim();
  if (!vendorProfileId) throw new Error('Invalid vendor_profile_id');

  const businessName = String(formData.get('business_name') ?? '').trim();
  if (businessName.length === 0) {
    throw new Error('Add the business name.');
  }
  // 📏 50 AT MOST (owner 2026-11-06).
  if (businessName.length > SHOP_NAME_MAX) {
    throw new Error(SHOP_NAME_TOO_LONG);
  }
  const tagline = nullIfBlank(formData.get('tagline'));
  const locationCity = nullIfBlank(formData.get('location_city'));
  const hqAddress = nullIfBlank(formData.get('hq_address'));
  const contactEmail = nullIfBlank(formData.get('contact_email'));
  const contactPhoneRaw = nullIfBlank(formData.get('contact_phone'));
  // Same rule as everywhere else. An admin seeding a shop is the one path that
  // could otherwise plant a number the vendor themselves would be refused for —
  // and the vendor inherits it on claim, so the bad value arrives wearing our
  // own approval.
  const parsedPhone = contactPhoneRaw ? parsePhPhone(contactPhoneRaw) : null;
  if (contactPhoneRaw && !parsedPhone?.ok) {
    throw new Error(
      'That contact number isn’t a Philippine number. Use 09XX XXX XXXX, or a landline with its area code.',
    );
  }
  const contactPhone = parsedPhone?.ok ? parsedPhone.e164 : null;
  const services = parseCsvList(formData.get('services'));
  const isPublished = formData.get('is_published') === 'on';

  const admin = createAdminClient();
  const { data: updated, error: updateErr } = await admin
    .from('vendor_profiles')
    .update({
      business_name: businessName,
      tagline,
      location_city: locationCity,
      hq_address: hqAddress,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      services,
      is_published: isPublished,
      updated_at: new Date().toISOString(),
    })
    .eq('vendor_profile_id', vendorProfileId)
    .is('user_id', null)
    // ── A FILTER THAT MATCHES NOTHING IS NOT AN ERROR ────────────────────────
    // `.is('user_id', null)` is deliberate — it stops an admin overwriting a
    // profile a vendor claimed mid-edit. But on a CLAIMED shop it matches zero
    // rows and PostgREST returns no error, so the admin pressed Save, saw no
    // complaint, and nothing changed. Silence that looks exactly like success.
    // Asking for the rows back is what makes the refusal visible.
    .select('vendor_profile_id');
  if (updateErr) throw new Error(updateErr.message);
  if (!updated || updated.length === 0) {
    throw new Error(
      'This shop belongs to a supplier, so it can’t be edited here. Ask them to change it in My Shop — or approve a correction request from /admin/corrections.',
    );
  }

  // Best-effort geocode on save. Failures are silent; admin re-saves to
  // retry or sets coords manually via a future tool.
  const geocodeQuery = hqAddress ?? locationCity;
  if (geocodeQuery) {
    const { geocodeNominatim } = await import('@/lib/geo');
    const geo = await geocodeNominatim(geocodeQuery);
    if (geo) {
      await admin
        .from('vendor_profiles')
        .update({
          hq_latitude: geo.latitude,
          hq_longitude: geo.longitude,
        })
        .eq('vendor_profile_id', vendorProfileId)
        .is('user_id', null);
    }
  }

  revalidateShopPage(vendorProfileId);
  revalidatePath(`/admin/vendors/${vendorProfileId}/edit`);
  revalidatePath('/admin/vendors');
}

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseCsvList(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 64)
    .slice(0, 30);
}

// 🚨 WAS A PRIVATE FOUR-VALUE LIST that silently disagreed with the six-option
// dropdowns posting to it — picking Supplier Plus threw `Invalid tier.` as an unhandled
// error. Now the ONE list, shared with every `<select>` that posts here, so the
// offered set and the accepted set cannot drift apart again. See its docblock.
const VENDOR_TIER_VALUES = VENDOR_TIER_SETTABLE;

/**
 * Where a `setVendorTier` / `issueVendorSkuComp` form came from, for the
 * optional `return_to` field. Same shape as free-windows-actions.ts's
 * `RETURN_TARGETS` — an allowlist, not a bare passthrough, so a form field
 * can never become an open redirect. `/admin/gifts` is the only surface that
 * posts here besides each action's own default page.
 */
const GIFTS_RETURN_TARGET = '/admin/gifts';

function wantsGiftsReturn(formData: FormData): boolean {
  return String(formData.get('return_to') ?? '').trim() === GIFTS_RETURN_TARGET;
}

/**
 * Set a vendor's subscription tier (`vendor_profiles.tier_state`). Until the
 * self-serve subscription checkout lands (Phase D), this is the ONLY way to
 * reach Pro/Enterprise — every paid-tier capability gate is inert without it.
 * Canonical tiers: Vendor_Tier_Capability_Matrix_2026-06-07.md.
 *
 * The verified→tier backfill set tier_state='verified' for verified vendors;
 * this lets an admin promote a vendor to pro/enterprise (e.g. after confirming
 * an off-platform subscription payment) or correct a tier. Audit-logged.
 */
export async function setVendorTier(formData: FormData): Promise<void> {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): plans · escalated.
  await requireAdminCan('plans', 'escalated');
  // (After the areas × levels gate above: sending a gift is a plans · escalated act too.)
  // 🎁 The same shop panel also SENDS a Setnayan gift (owner 14 Nov 2026) — gift stock, or 28 days of a plan the shop
  // chooses when to start. A branch of this action rather than a new export (the server-action budget is at its
  // ceiling); nothing is granted here — the shop's own press is the claim (`setnayan_shop_gift_claim`).
  if (String(formData.get('op') ?? '') === 'setnayan_gift') return sendSetnayanGiftFromPanel(formData, adminUserId);
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  const tier = String(formData.get('tier_state') ?? '').trim();
  if (vendorId.length === 0) throw new Error('Missing vendor_id.');
  if (!(VENDOR_TIER_VALUES as readonly string[]).includes(tier)) {
    throw new Error('Invalid tier.');
  }

  // Required + logged (2026-09-04) — until self-serve checkout ships, every
  // non-free tier on this page IS a comp with no invoice behind it; there was
  // no record of WHY beyond whoever remembered to leave a Slack message. Same
  // 10-char minimum as revokeCompGrant's reason field, not issueCompGrant's
  // 20-char rationale — this form sets a tier in one click, not a multi-SKU
  // grant, so the friction should match.
  const reasonRaw = String(formData.get('reason') ?? '').trim();
  if (reasonRaw.length < 10) {
    throw new Error(
      'Write a short reason (at least 10 characters) for this tier change — it is logged.',
    );
  }

  // Parse optional end-date. Free tier always clears it; paid tiers use the
  // admin-supplied date or null (open-ended comp access).
  let tierExpiresAt: string | null = null;
  if (tier !== 'free') {
    const raw = String(formData.get('tier_expires_at') ?? '').trim();
    if (raw.length > 0) {
      const parsed = new Date(raw);
      if (isNaN(parsed.getTime())) throw new Error('Invalid end date.');
      if (parsed <= new Date()) throw new Error('End date must be in the future.');
      tierExpiresAt = parsed.toISOString();
    }
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from('vendor_profiles')
    .select('tier_state, tier_expires_at, business_name, public_id')
    .eq('vendor_profile_id', vendorId)
    .maybeSingle();
  if (!before) throw new Error('Supplier not found.');

  // tier_source='admin_comp' on every write, not just the default — this is
  // the ONLY writer of a non-free tier today (see fetchCompedVendors's
  // trip-wire docblock), so stamping it explicitly here means the day a
  // self-serve writer is added elsewhere, this one's rows are already correct
  // rather than relying on a column default nobody remembers to revisit.
  const { error } = await admin
    .from('vendor_profiles')
    .update({ tier_state: tier, tier_expires_at: tierExpiresAt, tier_source: 'admin_comp' })
    .eq('vendor_profile_id', vendorId);
  if (error) throw new Error(error.message);

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'vendor_tier_set',
    target_id: vendorId,
    actor_user_id: adminUserId,
    metadata: {
      business_name: before.business_name,
      public_id: before.public_id,
      from_tier: before.tier_state ?? null,
      to_tier: tier,
      from_expires_at: (before as { tier_expires_at?: string | null }).tier_expires_at ?? null,
      to_expires_at: tierExpiresAt,
      reason: reasonRaw,
    },
  });
  if (auditErr) {
    console.error('[setVendorTier] audit log insert failed', auditErr.message);
  }

  // ⚠ THE SUBSCRIPTION TOKEN BUNDLE WAS REMOVED HERE 2026-08-07. Setting a
  // vendor to Pro/Enterprise used to also call grant_vendor_lifetime_tokens for
  // 5/10 tokens. It was the LAST live writer of the currency in the app — the
  // verification bonus had already been retired by migration 20270110320020 —
  // so leaving it would have kept minting a currency that buys nothing (owner
  // 2026-07-21: "token can retire, there should be nothing that needs token
  // anymore"). The RPC still exists; nothing calls it.

  revalidateShopPage(vendorId);
  revalidatePath(`/admin/vendors/${vendorId}/plan`);
  revalidatePath('/admin/vendors');

  // Optional `return_to=/admin/gifts` — a grant made FROM the gifts console
  // lands back there instead of the vendor's own /plan page. Everything else
  // (the vendor plan page itself, direct links) keeps the pre-existing
  // redirect, since /admin/vendors/:id/plan reads its own `?tier=` banner.
  if (wantsGiftsReturn(formData)) {
    revalidatePath(GIFTS_RETURN_TARGET);
    const banner = `Tier for ${before.business_name} set to ${TIER_LABEL[asVendorTier(tier)]}.`;
    redirect(`${GIFTS_RETURN_TARGET}?banner=${encodeURIComponent(banner)}`);
  }
  redirect(`/admin/vendors/${vendorId}/plan?tier=${tier}`);
}

/**
 * The vendor add-on SKUs an admin comp can grant FOR REAL. Deliberately a
 * short, explicit map rather than "any SKU string" — every vendor add-on
 * OTHER than Papic Challenges has its own resolver with no shared choke point
 * (lib/promo-free-windows.ts docblock on `vendorTierOfSku`), so comping one
 * means writing that SKU's own direct-grant branch below, not adding a string
 * to an array and hoping something reads it. An entry here is a PROMISE that
 * `issueVendorSkuComp` actually provisions it, not just records it.
 */
const VENDOR_COMPABLE_SKUS = {
  [VENDOR_PHOTO_CHALLENGE_SKU_CODE]: { label: 'Papic Challenges (28 days)' },
} as const;

type VendorCompableSku = keyof typeof VENDOR_COMPABLE_SKUS;

/**
 * Grant a vendor ONE Papic Challenges cycle for free — the SKU-level sibling
 * of `setVendorTier` (which comps the whole subscription tier, not one
 * add-on). Uses `comp_grants.vendor_profile_id`, dormant until now: its only
 * prior reader is `enforce_vendor_self_comp_quota` (BEFORE INSERT trigger,
 * migration slug `self_review_gate`), and that trigger counts a
 * `vendor_profile_id` row ONLY when `source = 'vendor_self_comp'`. This
 * action always writes `source: 'external_promo'`, so an admin-issued row can
 * never silently consume the target vendor's own quarterly self-comp
 * allowance — verified by reading the trigger body, not assumed.
 *
 * The grant is REAL, not a ledger entry that looks like one: it writes the
 * exact column the vendor's own self-serve free-cycle path writes
 * (`vendor_profiles.papic_challenge_expires_at`), which is the ONLY thing
 * `public.vendor_papic_challenge_entitled()` checks (migration
 * `one_way_to_buy_a_challenge`). No order is minted — unlike the vendor
 * self-serve free path, there is no billing history to justify; the
 * `comp_grants` row IS the audit trail here, same role `admin_audit_log`
 * plays for `setVendorTier`.
 */
/**
 * ── A COMP IS MONEY, SO IT TAKES TWO ADMINS (register LAU-19) ───────────────
 *
 * `admin_approval_requests` has enforced four eyes in the DATABASE since
 * 2026-09-30 (`admin_approval_four_eyes`: `decided_by <> initiated_by`), and
 * its vocabulary gated `grant_internal_account`, `grant_team_pool`,
 * `promote_to_admin`, `approve_fraud_wipe_ban` and `approve_journal_spotlight`.
 * Every one of those is a PRIVILEGE. None is money.
 *
 * 🔑 SO A SINGLE ADMIN COULD GRANT A COMP — extending a vendor's paid
 * entitlement and writing a `comp_grants` row carrying `retail_value_centavos`
 * — with nobody else involved. The intent was clearly there: `comp_grants` has
 * an `approved_by` column, and this insert set it to `null` on every grant.
 * The column was built for the second admin and never given one.
 *
 * This splits the one action in two, on the `executeFraudWipeBan` precedent:
 *
 *   issueVendorSkuComp   — validates, then OPENS an approval. Grants nothing.
 *   executeVendorSkuComp — the whole grant, reachable only from the approvals
 *                          dispatcher, after a DIFFERENT admin has confirmed.
 *
 * ⚠ The entitlement expiry is computed at EXECUTION, not at request time. A
 * comp approved two days later must stack from the expiry as it is then —
 * freezing the date into the payload would silently shorten the grant.
 */
export async function issueVendorSkuComp(formData: FormData): Promise<void> {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): gifts_comps · escalated.
  await requireAdminCan('gifts_comps', 'escalated');
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  const sku = String(formData.get('sku') ?? '').trim();
  if (vendorId.length === 0) throw new Error('Missing vendor_id.');
  if (!Object.prototype.hasOwnProperty.call(VENDOR_COMPABLE_SKUS, sku)) {
    throw new Error('Invalid SKU.');
  }
  const reasonRaw = String(formData.get('reason') ?? '').trim();
  if (reasonRaw.length < 10) {
    throw new Error(
      'Write a short reason (at least 10 characters) for this comp — it is logged.',
    );
  }

  const admin = createAdminClient();
  const { data: vendor } = await admin
    .from('vendor_profiles')
    .select('business_name, public_id')
    .eq('vendor_profile_id', vendorId)
    .maybeSingle();
  if (!vendor) throw new Error('Supplier not found.');

  // One pending comp per vendor+SKU — a second press must not open a second
  // approval that a second admin could grant twice.
  const { data: already } = await admin
    .from('admin_approval_requests')
    .select('approval_id')
    .eq('action_type', 'approve_comp_grant')
    .eq('target_id', vendorId)
    .eq('status', 'pending')
    .contains('payload', { sku })
    .maybeSingle();
  if (already) {
    throw new Error('A comp for this SKU is already waiting on a second admin.');
  }

  const { error: insErr } = await admin.from('admin_approval_requests').insert({
    action_type: 'approve_comp_grant',
    target_id: vendorId,
    payload: { sku, reason: reasonRaw },
    rationale: reasonRaw,
    initiated_by: adminUserId,
    // 72 hours, matching the sponsored-spotlight window: a comp is not
    // time-critical, and an expired request is safer than a stale one.
    expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
  });
  if (insErr) throw new Error(`Could not open the approval: ${insErr.message}`);

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'vendor_sku_comp_requested',
    target_id: vendorId,
    actor_user_id: adminUserId,
    metadata: {
      business_name: vendor.business_name,
      public_id: vendor.public_id,
      sku,
      reason: reasonRaw,
      status: 'pending_second_admin',
    },
  });
  if (auditErr) {
    console.error('[issueVendorSkuComp] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/approvals');
  const label = VENDOR_COMPABLE_SKUS[sku as VendorCompableSku].label;
  const banner = `${vendor.business_name}: ${label} comp is waiting on a second admin.`;
  if (wantsGiftsReturn(formData)) {
    revalidatePath(GIFTS_RETURN_TARGET);
    redirect(`${GIFTS_RETURN_TARGET}?banner=${encodeURIComponent(banner)}`);
  }
  redirect(`/admin/vendors/${vendorId}/plan?banner=${encodeURIComponent(banner)}`);
}

/**
 * The grant itself. Called ONLY by the approvals dispatcher, after a different
 * admin has confirmed — the four-eyes rule is enforced by the atomic claim and
 * by `admin_approval_four_eyes` in the database, never by this function.
 */
export async function executeVendorSkuComp(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    vendorProfileId: string;
    sku: string;
    reason: string;
    initiatedByAdminId: string;
    confirmingAdminId: string;
  },
): Promise<void> {
  const { vendorProfileId, sku, reason, initiatedByAdminId, confirmingAdminId } = input;

  const { data: vendor } = await admin
    .from('vendor_profiles')
    .select('business_name, public_id, papic_challenge_expires_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!vendor) throw new Error('Supplier not found.');

  const currentExpiry =
    (vendor as { papic_challenge_expires_at?: string | null }).papic_challenge_expires_at ??
    null;
  // Stacks from the LATER of now / the current expiry (same rule the vendor's
  // own free-activation path uses) — a comp on top of a live subscription
  // extends it rather than truncating time the vendor already has.
  const newExpiry = nextPhotoChallengeExpiry(currentExpiry, Date.now());

  const { error: grantErr } = await admin
    .from('vendor_profiles')
    .update({ papic_challenge_expires_at: newExpiry })
    .eq('vendor_profile_id', vendorProfileId);
  if (grantErr) throw new Error(grantErr.message);

  // The comp's recorded retail value — the catalogue row, else the guarded fallback exactly as before (admin record only).
  const pricePhp = (await fetchVendorPhotoChallengePricePhp(admin)) ?? VENDOR_PHOTO_CHALLENGE_FALLBACK_PHP;

  const { error: insertErr } = await admin.from('comp_grants').insert({
    user_id: null,
    vendor_profile_id: vendorProfileId,
    source: 'external_promo',
    scope: 'specific_skus',
    scoped_skus: [sku],
    expiry: newExpiry,
    retail_value_centavos: pricePhp * 100,
    rationale: reason,
    granted_by: initiatedByAdminId,
    // The column that was always null. This is what it was for.
    approved_by: confirmingAdminId,
  });
  if (insertErr) {
    // The entitlement write already succeeded — rolling it back would take
    // away what the admins just confirmed granting. Same "don't undo a real
    // grant over an audit-row failure" call issueCompGrant makes; log for
    // Sentry rather than throw.
    console.error('[executeVendorSkuComp] comp_grants insert failed', insertErr.message);
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'vendor_sku_comp_issued',
    target_id: vendorProfileId,
    actor_user_id: confirmingAdminId,
    metadata: {
      business_name: vendor.business_name,
      public_id: vendor.public_id,
      sku,
      from_expires_at: currentExpiry,
      to_expires_at: newExpiry,
      retail_value_centavos: pricePhp * 100,
      reason,
      initiated_by: initiatedByAdminId,
      approved_by: confirmingAdminId,
    },
  });
  if (auditErr) {
    console.error('[executeVendorSkuComp] audit log insert failed', auditErr.message);
  }

  revalidateShopPage(vendorProfileId);
  revalidatePath(`/admin/vendors/${vendorProfileId}/plan`);
  revalidatePath('/admin/vendors');
  revalidatePath(GIFTS_RETURN_TARGET);
}

/**
 * Grant / remove the founding-supplier override (`vendor_profiles.is_founder`).
 *
 * 🚨 THIS IS THE MISSING HANDLE. The override shipped on 2026-06-09 with a
 * migration, a column comment and two live readers in
 * `app/vendor-dashboard/services/actions.ts` — and NOTHING in the app ever wrote
 * it. The only row that has ever carried it was set by a hardcoded UUID inside
 * migration 20261013000000, so no second business could ever receive the perk.
 * Same shape as `papic_face_mode` (stored nothing for seven weeks) and
 * `live_media_public` (hid the broadcast from every uninvited visitor): a
 * read-only column typechecks, has RLS, has tested readers, and simply always
 * takes the false branch. Registered in `lib/gates-have-handles.test.ts` so it
 * cannot go writer-less again.
 *
 * WHAT IT ACTUALLY GRANTS, precisely: unlimited parent-categories and unlimited
 * services-per-leaf on service creation/edit. Nothing else — the old token-gate
 * bypass in `unlock_vendor_event` was dropped at migration 20270221294989, and
 * the token currency is retired entirely. It is NOT a tier: it composes on top
 * of `tier_state`, so it neither promotes nor demotes a paying vendor, and it
 * moves no money.
 *
 * Service-role client because `vendor_profiles` has no admin write policy for
 * this column; audit-logged like every other admin mutation here.
 */
export async function setVendorFoundingSupplier(formData: FormData): Promise<void> {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): gifts_comps · escalated.
  await requireAdminCan('gifts_comps', 'escalated');
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  const raw = String(formData.get('is_founder') ?? '').trim();
  if (vendorId.length === 0) throw new Error('Missing vendor_id.');
  // Explicit on/off rather than a checkbox: an unchecked box posts NOTHING, so
  // a checkbox-shaped control cannot tell "remove it" apart from "the form did
  // not include the field", and would silently remove the perk on any partial
  // submit.
  if (raw !== 'on' && raw !== 'off') throw new Error('Invalid founding-supplier value.');
  const next = raw === 'on';

  const admin = createAdminClient();
  // ⚠ Supabase RESOLVES with `{ error }` — it does not throw — so a rejected
  // read arrives as `data: null` and would read exactly like "vendor not found".
  const { data: before, error: readErr } = await admin
    .from('vendor_profiles')
    .select('is_founder, business_name, public_id')
    .eq('vendor_profile_id', vendorId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!before) throw new Error('Supplier not found.');

  const { error } = await admin
    .from('vendor_profiles')
    .update({ is_founder: next })
    .eq('vendor_profile_id', vendorId);
  if (error) throw new Error(error.message);

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: next ? 'vendor_founding_supplier_grant' : 'vendor_founding_supplier_revoke',
    target_id: vendorId,
    actor_user_id: adminUserId,
    metadata: {
      business_name: before.business_name,
      public_id: before.public_id,
      from_is_founder:
        (before as { is_founder?: boolean | null }).is_founder === true,
      to_is_founder: next,
    },
  });
  if (auditErr) {
    console.error('[setVendorFoundingSupplier] audit log insert failed', auditErr.message);
  }

  revalidateShopPage(vendorId);
  revalidatePath(`/admin/vendors/${vendorId}/plan`);
  revalidatePath('/admin/vendors');
  redirect(`/admin/vendors/${vendorId}/plan?founding=${next ? 'granted' : 'removed'}`);
}

/** The panel's "Send a Setnayan gift" form (see `setVendorTier`). Lands back on the panel with ?shop_gift=sent|<error>. */
async function sendSetnayanGiftFromPanel(formData: FormData, adminUserId: string): Promise<void> {
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(vendorId)) throw new Error('Missing vendor_id.');
  const what = String(formData.get('gift') ?? '').trim();
  const note = String(formData.get('note') ?? '').trim() || null;
  const admin = createAdminClient();
  const res = what.startsWith('plan:')
    ? await sendSetnayanShopGift(admin, { vendorProfileId: vendorId, adminUserId, type: 'plan', tier: what.slice(5), note })
    : what.startsWith('stock:')
      ? await sendSetnayanShopGift(admin, {
          vendorProfileId: vendorId,
          adminUserId,
          type: 'stock',
          packCode: what.slice(6),
          units: Number(formData.get('units') ?? 1),
          note,
        })
      : ({ ok: false, error: 'Pick a gift to send.' } as const);
  if (res.ok) {
    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action: 'setnayan_shop_gift_sent',
      target_id: vendorId,
      actor_user_id: adminUserId,
      metadata: { gift_id: res.giftId, gift: what, units: Number(formData.get('units') ?? 1), note },
    });
    if (auditErr) console.error('[sendSetnayanGiftFromPanel] audit log insert failed', auditErr.message);
  }
  revalidatePath('/admin/gifts');
  redirect(
    `/admin/gifts?grant_vendor=${vendorId}&shop_gift=${res.ok ? 'sent' : encodeURIComponent(res.error)}#setnayan-shop-gift`,
  );
}
