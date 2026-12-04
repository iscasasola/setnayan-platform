import 'server-only';
import { isPaidSize } from '@/lib/vendor-tier-caps';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayServiceLabel } from '@/lib/vendors';
import {
  SHARE_ARTIFACT_LABEL,
  coupleCreationCaption,
  shareConsentPostableFrom,
  SHARE_PULL_WINDOW_HOURS,
  vendorFeatureCaption,
  type ShareArtifactType,
  type ShareCreditMode,
} from '@/lib/social-sharing';
import {
  claimFreeSlot,
  reslotKind,
  slotClashLosers,
  slotVerdict,
  type DailySlot,
  kindsAtHour,
} from '@/lib/social/governor';
import { sweepLiveUpdate } from '@/lib/social/live-update.server';
import { sweepUsageFactPost } from '@/lib/social/usage-facts.server';
import {
  handOffToFacebook,
  settleFacebookPosts,
  withdrawAllFromFacebook,
  recoverStuckHandOffs,
  retryTakedowns,
  takeDownRevoked,
  withdrawFromFacebook,
} from '@/lib/social/fb-queue';
import { isRecapSocialShareAllowed } from '@/lib/social/recap-post';
import { isBadgeSocialShareAllowed } from '@/lib/social/badge-post';
import { vendorIdFromBadgeRef } from '@/lib/social/lane-s';
import { sweepMilestones } from '@/lib/social/milestones';
import { runAdsTick } from '@/lib/social/meta-ads/engine';
import { sweepJournalArticles } from '@/lib/social/articles-sweep';
import { commentOnFacebookPost, facebookOps, isFacebookConfigured, postToFacebookPage } from '@/lib/social/facebook';
import { isInstagramConfigured, postToInstagramFeed } from '@/lib/social/instagram';
import { isTikTokConfigured, postPhotoToTikTok } from '@/lib/social/tiktok';
import { siteUrl, socialCardUrl } from '@/lib/social/urls';

/**
 * apps/web/lib/social/flush.ts — THE ENGINE of the social auto-publish
 * pipeline (corpus `03_Strategy/Social_Sharing_Program_2026-06-12.md` § 8 +
 * § 8.3b · migration 20261204000000_social_autopublish).
 *
 * CRON-FREE by lock ([[project_setnayan_cron_free]]): `runSocialFlush()` is
 * fired via Next 15 `after()` from a few high-traffic server renders (admin
 * layout · admin social queue · public /vendors marketplace), so dispatch
 * piggybacks on organic traffic. A 10-minute throttle + a single-row
 * conditional-UPDATE claim on social_publish_settings.last_flush_at keep
 * concurrent renders from double-flushing. FACEBOOK HOLDS THE SCHEDULE (owner
 * 2026-11-28: "schedule posts on Facebook itself and stay cron-free"): each
 * visit's flush hands the next ~7 days of slot posts to Facebook as scheduled
 * posts (lib/social/fb-queue.ts), so they go out at the slot with nobody on
 * the site — no timer, no secret, no cron.
 *
 * Two phases per flush:
 *   1. SWEEP-COMPOSE — always runs, even with autopublish off, so the admin
 *      queue shows what WOULD post: new couple-creation consents (48h pull
 *      window), unfeatured verified vendors, one Journal article teaser at a
 *      time (lib/social/articles-sweep.ts), freshly crossed milestones
 *      (real counts with test + sample data left out · aggregate numbers
 *      only · lib/social/milestones.ts), an evergreen
 *      content floor when the page goes quiet, take-down awareness for
 *      revoked consents, then the SLOTS (owner 2026-11-28, lib/social/governor.ts):
 *      rows on a missed or non-slot time are re-slotted, a planned post wins a
 *      contested slot, every waiting auto-post gets the next free 14:00, and
 *      an empty 14:00 today gets the live update (lib/social/live-update.server.ts).
 *      The planned library (source_type 'library') arrives by migration with
 *      its own slot and is never re-composed.
 *   2. DISPATCH — only when autopublish_enabled AND at least one platform is
 *      enabled + configured (Facebook and/or Instagram): publish up to 3 due
 *      rows to every enabled+configured platform, with per-row claim
 *      (scheduled → publishing) so a concurrent flush can never double-post,
 *      and per-row try/catch so one bad row never kills the batch. Every post
 *      now carries a branded 1080×1080 card (Phase B · lib/social/card.tsx) —
 *      its public on-the-fly URL is the media for both platforms, which also
 *      upgrades Facebook from a text/link post to a photo post.
 *
 * Everything runs on the service-role client — these tables are admin-only
 * under RLS and the flush has no user session.
 */

/** Min gap between flushes — makes the after() hooks effectively free. */
const FLUSH_THROTTLE_MS = 10 * 60 * 1000;

/** Couple-creation pull window: 48h for the team/couple to pull the post. */
const CREATION_HOLD_MS = SHARE_PULL_WINDOW_HOURS * 60 * 60 * 1000;

/** Evergreen floor: repost only when the page had nothing for 3 days … */
const EVERGREEN_QUIET_MS = 3 * 24 * 60 * 60 * 1000;
/** … and never reuse an item more often than every 60 days. */
const EVERGREEN_REUSE_MS = 60 * 24 * 60 * 60 * 1000;

/** Max Facebook publishes per flush — bursts stay small even with a backlog. */
const DISPATCH_BATCH_SIZE = 3;

type AdminClient = ReturnType<typeof createAdminClient>;

type PostRow = {
  post_id: string;
  source_type:
    | 'couple_creation'
    | 'vendor_feature'
    | 'milestone'
    | 'announcement'
    | 'evergreen'
    | 'event_recap'
    | 'supplier_badge'
    | 'library'
    | 'live_update'
    | 'usage_fact';
  source_ref: string;
  title: string | null;
  body: string;
  media_url: string | null;
  link_url: string | null;
  publish_after: string | null;
  hold_until: string | null;
  scheduled_for: string | null;
  status: string;
  platform_results: Record<string, unknown>;
  /** morning · afternoon · evening · holiday (migration 20271365405436); null on older rows. */
  slot: string | null;
  /** Posted as the first comment right after the Facebook post (the library's "Pinned first comment"). */
  first_comment: string | null;
  /** The ordered photos of a multi-photo post (2+ → one Facebook post, all or nothing). */
  media_urls: string[] | null;
};

/**
 * Entry point — safe to fire-and-forget from `after()`. Never throws: every
 * failure is logged and swallowed so a flush hiccup can't surface anywhere
 * near a user-facing render.
 *
 * Returns whether this call won the claim and ran (false = throttled, or another visit holds it).
 */
export async function runSocialFlush(): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const now = new Date();

    // ── Throttle + concurrency claim ─────────────────────────────────────
    // Single-row conditional UPDATE: only the caller that successfully moves
    // last_flush_at forward owns this flush. Concurrent after() invocations
    // (or a second Vercel region) lose the claim and bail.
    const cutoffIso = new Date(now.getTime() - FLUSH_THROTTLE_MS).toISOString();
    const { data: claim, error: claimErr } = await admin
      .from('social_publish_settings')
      .update({ last_flush_at: now.toISOString(), updated_at: now.toISOString() })
      .eq('id', true)
      .or(`last_flush_at.is.null,last_flush_at.lt.${cutoffIso}`)
      .select('autopublish_enabled, facebook_enabled, instagram_enabled, tiktok_enabled');
    if (claimErr) {
      logQueryError('runSocialFlush (claim)', claimErr);
      return false;
    }
    if (!claim || claim.length === 0) return false; // throttled or lost the claim
    const settings = claim[0] as {
      autopublish_enabled: boolean;
      facebook_enabled: boolean;
      instagram_enabled: boolean;
      tiktok_enabled: boolean;
    };

    // ── First: a pulled post Facebook still holds is deleted there (it would publish unseen otherwise).
    await retryTakedowns(admin, facebookOps);

    // ── Phase 1: sweep-compose (always — the queue UI shows upcoming posts
    // even while the master switch is off) ────────────────────────────────
    await sweepCoupleCreations(admin, now);
    await sweepVendorFeatures(admin, now);
    await sweepJournalArticles(admin, now, settings);
    await sweepMilestones(admin);
    await sweepEvergreenFloor(admin, now);
    await sweepTakedowns(admin, now);
    await reslotQueue(admin, now);
    await assignSchedules(admin, now);
    await sweepLiveUpdate(admin, now);
    // Real usage facts: today's snapshot, and once a week a Claude-drafted post 7+ days ahead (owner 2026-11-30).
    await sweepUsageFactPost(admin, now);

    // ── Phase 2: dispatch (master switch + ≥1 enabled+configured platform) ─
    // TikTok auto-post is GATED behind isTikTokConfigured() (a token present):
    // until the owner completes OAuth + the Content Posting API audit, ttLive
    // is false and the TikTok leg is simply skipped — the assisted-manual panel
    // in /admin/social-queue is what works (Phase C).
    const fbConfigured = await isFacebookConfigured();
    const fbLive = settings.facebook_enabled && fbConfigured;
    const igLive = settings.instagram_enabled && (await isInstagramConfigured());
    const ttLive = settings.tiktok_enabled && (await isTikTokConfigured());

    // ── Facebook holds the schedule (owner 2026-11-28: schedule posts on
    // Facebook itself, stay cron-free) — lib/social/fb-queue.ts. ───────────
    if (fbConfigured) {
      // A hand-off cut off after its claim (id never saved, or a failed call never checked) is reconciled first.
      await recoverStuckHandOffs(admin, now, facebookOps);
      if (settings.autopublish_enabled && fbLive) {
        // A recap or badge post already on Facebook whose gate has since closed is taken back and pulled.
        await regateScheduledOnFacebook(admin, now);
        // Top the Facebook queue up to the next ~7 days.
        await handOffToFacebook(admin, now, facebookOps, (row) => shareGatePasses(admin, row as unknown as PostRow));
      } else {
        // The switch is off: nothing may go out on Facebook's clock either.
        await withdrawAllFromFacebook(admin, now, facebookOps);
      }
      // The first visit after a slot: confirm it went out, add the first comment, run the other platforms.
      const settled = await settleFacebookPosts(admin, now, facebookOps);
      for (const row of settled) {
        const post = row as unknown as PostRow;
        const fbUrl = `https://www.facebook.com/${row.facebook_post_id}`;
        if (settings.autopublish_enabled && (igLive || ttLive) && slotVerdict(row, now) === 'publish') {
          const other = await otherPlatformLegs(post, { instagram: igLive, tiktok: ttLive }, post.media_url || socialCardUrl(post.post_id));
          if (Object.keys(other.legs).length > 0) {
            const { error: legsErr } = await admin
              .from('social_posts')
              .update({ platform_results: { ...(row.platform_results ?? {}), ...other.legs }, updated_at: new Date().toISOString() })
              .eq('post_id', row.post_id);
            if (legsErr) logQueryError('runSocialFlush (record other platforms)', legsErr, { post_id: row.post_id });
          }
        }
        await stampSource(admin, post, fbUrl, new Date().toISOString());
      }
    }

    // Publish-now dispatch: whatever is due inside an open slot and was not handed to Facebook (a post composed
    // under 10 minutes before its slot, or Instagram/TikTok with Facebook off).
    if (settings.autopublish_enabled && (fbLive || igLive || ttLive)) {
      await dispatchDuePosts(admin, now, {
        facebook: fbLive,
        instagram: igLive,
        tiktok: ttLive,
      });
    }

    // Setnayan's own Facebook ads (owner 2026-11-30) ride on the same visit: its own 15-minute claim, on hold until
    // the owner's ads switch and ad account are set, and never throws.
    await runAdsTick(now);
    return true;
  } catch (err) {
    logQueryError('runSocialFlush (unexpected)', err);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sweep a: couple-creation consents → posts.
// Live (un-revoked) consents that don't have a post row yet. publish_after =
// event_date + 7d (the content gate — mirrors shareConsentPublishGatePassed);
// hold_until = now + 48h (the pull window, § 8.3b). Consents on events with
// no date yet are SKIPPED, not composed — the gate has nothing to anchor to;
// the sweep picks them up automatically once the couple sets a date.
// ─────────────────────────────────────────────────────────────────────────────
async function sweepCoupleCreations(admin: AdminClient, now: Date): Promise<void> {
  const { data: consentData, error: consentErr } = await admin
    .from('marketing_share_consents')
    .select('consent_id, event_id, artifact_type, artifact_ref, credit_mode')
    .is('revoked_at', null)
    .order('consented_at', { ascending: true })
    .limit(500);
  if (consentErr) {
    logQueryError('runSocialFlush (consents sweep)', consentErr);
    return;
  }
  const consents = (consentData ?? []) as Array<{
    consent_id: string;
    event_id: string;
    artifact_type: ShareArtifactType;
    artifact_ref: string;
    credit_mode: ShareCreditMode;
  }>;
  if (consents.length === 0) return;

  const fresh = await withoutExistingPosts(
    admin,
    'couple_creation',
    consents,
    (c) => c.consent_id,
  );
  if (fresh.length === 0) return;

  // Event names + dates in one batch (no FK-joined select — relationship not
  // declared in the schema cache; matches /admin/social-queue).
  const eventIds = Array.from(new Set(fresh.map((c) => c.event_id)));
  const { data: eventData } = await admin
    .from('events')
    .select('event_id, display_name, event_date')
    .in('event_id', eventIds);
  const eventMap = new Map(
    ((eventData ?? []) as Array<{
      event_id: string;
      display_name: string | null;
      event_date: string | null;
    }>).map((e) => [e.event_id, e]),
  );

  for (const consent of fresh) {
    const ev = eventMap.get(consent.event_id);
    const postableFrom = shareConsentPostableFrom(ev?.event_date ?? null);
    if (!postableFrom) continue; // no event date yet — sweep again later

    const coupleName = ev?.display_name ?? '';
    const { error } = await admin.from('social_posts').insert({
      source_type: 'couple_creation',
      source_ref: consent.consent_id,
      title: `${SHARE_ARTIFACT_LABEL[consent.artifact_type] ?? consent.artifact_type} · ${
        coupleName || 'A Setnayan event'
      }`,
      body: coupleCreationCaption({
        artifactType: consent.artifact_type,
        creditMode: consent.credit_mode,
        coupleName,
      }),
      media_url: null, // artifact renderer is Phase B
      link_url: 'https://www.setnayan.com',
      // Content gate at PH midnight of event_date + 7d (PH has no DST —
      // fixed +08:00, same rationale as lib/social/governor.ts).
      publish_after: new Date(`${postableFrom}T00:00:00+08:00`).toISOString(),
      hold_until: new Date(now.getTime() + CREATION_HOLD_MS).toISOString(),
    });
    // Unique-index conflicts (concurrent flush) are expected — ignore quietly.
    if (error && error.code !== '23505') {
      logQueryError('runSocialFlush (compose couple_creation)', error, {
        consent_id: consent.consent_id,
      });
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sweep b: vendor verification features → posts. Unnamed (category + region)
// for Free, named for active Pro+ — the owner-locked hybrid (tiers sell
// REACH · project_setnayan_vendor_hybrid_anonymity). No hold window: vendor
// features publish at the next governor slot (§ 8.3b).
// ─────────────────────────────────────────────────────────────────────────────
async function sweepVendorFeatures(admin: AdminClient, now: Date): Promise<void> {
  const { data: vendorData, error: vendorErr } = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, business_name, services, location_city, hq_region, tier_state, tier_expires_at',
    )
    .eq('public_visibility', 'verified')
    // PR-B — only auto-publish social features for VERIFIED vendors. An
    // unverified vendor is private (no public website / marketplace listing),
    // so it must never be auto-promoted to FB/IG. Mirrors the Explore gate.
    .eq('verification_state', 'verified')
    // Never auto-post a demo shop to Setnayan's pages (2026-09-30, DECISION_LOG 2026-09-29 "LANE 2 §2C" (1)).
    .eq('is_demo', false)
    .eq('social_feature_opt_out', false)
    .is('social_featured_at', null)
    .order('created_at', { ascending: true })
    .limit(200);
  if (vendorErr) {
    logQueryError('runSocialFlush (vendors sweep)', vendorErr);
    return;
  }
  const vendors = (vendorData ?? []) as Array<{
    vendor_profile_id: string;
    business_name: string;
    services: string[];
    location_city: string | null;
    hq_region: string | null;
    tier_state: string | null;
    tier_expires_at: string | null;
  }>;
  if (vendors.length === 0) return;

  const fresh = await withoutExistingPosts(
    admin,
    'vendor_feature',
    vendors,
    (v) => v.vendor_profile_id,
  );

  for (const vendor of fresh) {
    // Same Pro+ derivation as the queue page: tier_state guarded by
    // tier_expires_at because the downgrade sweep is login-driven.
    const proActive =
      isPaidSize(vendor.tier_state) && // every paid size since 2026-11-22 (was Pro and Ultra)
      (!vendor.tier_expires_at || new Date(vendor.tier_expires_at).getTime() > now.getTime());
    const categoryLabel = vendor.services?.[0]
      ? displayServiceLabel(vendor.services[0])
      : 'supplier';
    const region = vendor.hq_region ?? vendor.location_city ?? 'the Philippines';

    const { error } = await admin.from('social_posts').insert({
      source_type: 'vendor_feature',
      source_ref: vendor.vendor_profile_id,
      title: proActive
        ? `Vendor feature · ${vendor.business_name || 'Unnamed vendor'}`
        : `Vendor feature · a new ${categoryLabel.toLowerCase()} (unnamed · Free)`,
      body: vendorFeatureCaption({
        named: proActive,
        businessName: vendor.business_name ?? '',
        categoryLabel,
        region,
      }),
    });
    if (error && error.code !== '23505') {
      logQueryError('runSocialFlush (compose vendor_feature)', error, {
        vendor_profile_id: vendor.vendor_profile_id,
      });
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sweep b2: Journal articles → Facebook teasers — lives in lib/social/articles-sweep.ts. Paused 2026-11-16 with the
// blog; BACK ON 2026-11-24 because the Journal moved into Articles on 2026-11-17 (DECISION_LOG "THE JOURNAL MOVES
// INTO DISCOVER'S ARTICLES — ONE SOURCE"): each teaser links /articles/{slug}, one waits in the queue at a time,
// behind autopublish_enabled + facebook_enabled, and an article already teased (old or new slug) is never reposted.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Sweep c: milestones — lives in lib/social/milestones.ts (Lane S, 2026-11-10):
// real counts only (social_milestone_real_counts() leaves out internal / team /
// admin accounts, is_sample events and demo shops), a fourth metric
// users_joined, and its own switch milestone_autopost_enabled.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Sweep d: evergreen content floor. If the page has had nothing published or
// scheduled for 3 days, repost the least-recently-used active evergreen item
// (never the same item within 60 days) so the page never looks abandoned.
// ─────────────────────────────────────────────────────────────────────────────
async function sweepEvergreenFloor(admin: AdminClient, now: Date): Promise<void> {
  const quietCutoff = new Date(now.getTime() - EVERGREEN_QUIET_MS).toISOString();
  const { count: recentCount, error: recentErr } = await admin
    .from('social_posts')
    .select('post_id', { count: 'exact', head: true })
    .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
    .or(`created_at.gte.${quietCutoff},scheduled_for.gte.${quietCutoff}`);
  if (recentErr) {
    logQueryError('runSocialFlush (evergreen quiet check)', recentErr);
    return;
  }
  if ((recentCount ?? 0) > 0) return; // the page isn't quiet — no floor needed

  const reuseCutoff = new Date(now.getTime() - EVERGREEN_REUSE_MS).toISOString();
  const { data: itemData, error: itemErr } = await admin
    .from('social_evergreen_items')
    .select('item_id, title, body, media_url, link_url, last_used_at, times_used')
    .eq('is_active', true)
    .or(`last_used_at.is.null,last_used_at.lt.${reuseCutoff}`)
    .order('last_used_at', { ascending: true, nullsFirst: true })
    .limit(1);
  if (itemErr) {
    logQueryError('runSocialFlush (evergreen pick)', itemErr);
    return;
  }
  const item = (itemData ?? [])[0] as
    | {
        item_id: string;
        title: string;
        body: string;
        media_url: string | null;
        link_url: string | null;
        times_used: number;
      }
    | undefined;
  if (!item) return;

  const { error: composeErr } = await admin.from('social_posts').insert({
    source_type: 'evergreen',
    source_ref: item.item_id,
    title: item.title,
    body: item.body,
    media_url: item.media_url,
    link_url: item.link_url,
  });
  if (composeErr) {
    logQueryError('runSocialFlush (compose evergreen)', composeErr, { item_id: item.item_id });
    return;
  }

  await admin
    .from('social_evergreen_items')
    .update({
      last_used_at: now.toISOString(),
      times_used: item.times_used + 1,
      updated_at: now.toISOString(),
    })
    .eq('item_id', item.item_id);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sweep e: take-down awareness. A couple revoking consent must pull the post
// BEFORE it goes out — un-published rows flip to 'pulled' here. (Revokes
// after publishing stay the manual take-down lane in the admin Social Queue,
// 24h SLA — an API delete is Phase B.)
// ─────────────────────────────────────────────────────────────────────────────
async function sweepTakedowns(admin: AdminClient, now: Date): Promise<void> {
  const { data: pendingData, error: pendingErr } = await admin
    .from('social_posts')
    .select('post_id, source_ref, status, facebook_post_id, platform_results, scheduled_for, body')
    .eq('source_type', 'couple_creation')
    .in('status', ['scheduled', 'scheduled_on_fb', 'publishing'])
    .limit(500);
  if (pendingErr) {
    logQueryError('runSocialFlush (takedown scan)', pendingErr);
    return;
  }
  const pending = (pendingData ?? []) as Array<{
    post_id: string;
    source_ref: string;
    status: string;
    facebook_post_id: string | null;
    platform_results: Record<string, unknown> | null;
    scheduled_for: string | null;
    body: string;
  }>;
  if (pending.length === 0) return;

  const { data: revokedData, error: revokedErr } = await admin
    .from('marketing_share_consents')
    .select('consent_id')
    .in('consent_id', pending.map((p) => p.source_ref))
    .not('revoked_at', 'is', null);
  if (revokedErr) {
    logQueryError('runSocialFlush (takedown revoked lookup)', revokedErr);
    return;
  }
  const revoked = new Set(
    ((revokedData ?? []) as Array<{ consent_id: string }>).map((r) => r.consent_id),
  );
  const revokedRows = pending.filter((p) => revoked.has(p.source_ref));
  if (revokedRows.length === 0) return;
  // Facebook first: a post on its schedule, or handed over with its id unknown, is deleted there before the row is
  // pulled; a row whose Facebook side is not clear stays as it is (its slot held) and the next visit retries.
  await takeDownRevoked(admin, revokedRows, facebookOps, now);
}

// ─────────────────────────────────────────────────────────────────────────────
// Slot pass (owner 2026-11-28 · lib/social/governor.ts). Every queued row must
// sit on a slot instant: 08:00 · 14:00 · 20:00 Manila, or 12:00 for a planned
// holiday greeting. Three fixes, before any slot is handed out:
//   • a row whose slot closed unposted (no traffic reached the flush in that
//     hour), or that sits on an old non-slot time (the 12–1 PM / 7–9 PM windows
//     before 28 Nov), loses its time and is re-slotted below;
//   • a planned post (library row or holiday greeting) whose slot passed is
//     never posted late: it fails with the reason recorded;
//   • two rows on one slot: the planned post keeps it (slotClashLosers).
// ─────────────────────────────────────────────────────────────────────────────
async function reslotQueue(admin: AdminClient, now: Date): Promise<void> {
  // The last day (sent rows still guard their slot) through the next two days (nothing further out can be
  // missed or contested yet — the year-long planned library waits outside this window).
  const sinceIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const untilIso = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from('social_posts')
    .select('post_id, source_type, status, scheduled_for, slot, created_at, platform_results')
    .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
    .or(`status.eq.scheduled,scheduled_for.gte.${sinceIso}`)
    .lte('scheduled_for', untilIso)
    .order('scheduled_for', { ascending: true })
    .limit(1000);
  if (error) {
    logQueryError('runSocialFlush (slot scan)', error);
    return;
  }
  const rows = (data ?? []) as Array<{
    post_id: string;
    source_type: string;
    status: string;
    scheduled_for: string | null;
    slot: string | null;
    created_at: string;
    platform_results: Record<string, unknown> | null;
  }>;

  const toReslot = new Set<string>(slotClashLosers(rows));
  const missedPlanned: typeof rows = [];
  for (const row of rows) {
    if (row.status !== 'scheduled') continue;
    const verdict = slotVerdict(row, now);
    if (verdict === 'reslot') {
      // A planned post that missed its slot is never lost: it moves to the next free slot of its own kind
      // (assignSchedules reads its kind from `slot`, which is kept). Logged and recorded on the row.
      if (row.source_type === 'library' && row.scheduled_for && new Date(row.scheduled_for).getTime() < now.getTime()) {
        missedPlanned.push(row);
      } else {
        toReslot.add(row.post_id);
      }
    }
    if (verdict === 'expire') {
      const { error: expireErr } = await admin
        .from('social_posts')
        .update({
          status: 'failed',
          platform_results: {
            ...(row.platform_results ?? {}),
            dispatch: {
              status: 'failed',
              external_id: null,
              posted_at: null,
              error:
                'Missed its 12:00 holiday slot (no flush ran in that hour); a holiday greeting is never posted late. Retry puts it on the next free 2 PM.',
            },
          },
          updated_at: now.toISOString(),
        })
        .eq('post_id', row.post_id)
        .eq('status', 'scheduled');
      if (expireErr) logQueryError('runSocialFlush (expire holiday greeting)', expireErr, { post_id: row.post_id });
    }
  }
  for (const row of missedPlanned) {
    const missed = Array.isArray(row.platform_results?.missed_slots) ? (row.platform_results.missed_slots as unknown[]) : [];
    console.info(
      `[social] planned post ${row.post_id} missed its ${row.slot ?? 'unknown'} slot at ${row.scheduled_for} (no flush ran in that hour); moving it to the next free ${reslotKind(row)} slot.`,
    );
    const { error: moveErr } = await admin
      .from('social_posts')
      .update({
        scheduled_for: null,
        platform_results: {
          ...(row.platform_results ?? {}),
          missed_slots: [...missed, { slot: row.slot, scheduled_for: row.scheduled_for, noticed_at: now.toISOString() }],
        },
        updated_at: now.toISOString(),
      })
      .eq('post_id', row.post_id)
      .eq('status', 'scheduled');
    if (moveErr) logQueryError('runSocialFlush (move missed planned post)', moveErr, { post_id: row.post_id });
  }
  if (toReslot.size === 0) return;

  const { error: clearErr } = await admin
    .from('social_posts')
    .update({ scheduled_for: null, updated_at: now.toISOString() })
    .in('post_id', Array.from(toReslot))
    .eq('status', 'scheduled');
  if (clearErr) logQueryError('runSocialFlush (re-slot)', clearErr);
}

// ─────────────────────────────────────────────────────────────────────────────
// Governor pass: every 'scheduled' row without a slot gets the next FREE slot
// of its kind (owner 2026-11-30: seven daily slots, each with its job; one post
// per slot is the daily cap, planned posts counted). reslotKind decides the
// kind: the row's own slot, else its source's (a new shop → 10:00, a usage
// fact → 12:00), else 14:00. The floor is max(now, publish_after,
// hold_until), so a slot is never burned on a row that could not go out there.
// ─────────────────────────────────────────────────────────────────────────────
async function assignSchedules(admin: AdminClient, now: Date): Promise<void> {
  const { data: unscheduledData, error: unscheduledErr } = await admin
    .from('social_posts')
    .select('post_id, source_type, slot, publish_after, hold_until')
    .eq('status', 'scheduled')
    .is('scheduled_for', null)
    .order('created_at', { ascending: true })
    .limit(100);
  if (unscheduledErr) {
    logQueryError('runSocialFlush (unscheduled scan)', unscheduledErr);
    return;
  }
  const unscheduled = (unscheduledData ?? []) as Array<{
    post_id: string;
    source_type: string | null;
    slot: string | null;
    publish_after: string | null;
    hold_until: string | null;
  }>;
  if (unscheduled.length === 0) return;

  // Taken = every slot of that kind a post holds from the last 24h on, the planned library included (rows from
  // before the slot column have slot NULL and count for every kind). A planned slot missed here still wins it in
  // the next slot pass (slotClashLosers).
  const takenCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const takenByKind = new Map<DailySlot, Date[]>();
  for (const kind of new Set(unscheduled.map(reslotKind))) {
    const { data: takenData, error: takenErr } = await admin
      .from('social_posts')
      .select('scheduled_for')
      .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
      .or(`slot.is.null,slot.in.(${kindsAtHour(kind).join(',')})`)
      .gte('scheduled_for', takenCutoff)
      .order('scheduled_for', { ascending: true })
      .limit(1000);
    if (takenErr) {
      logQueryError('runSocialFlush (taken slots)', takenErr, { kind });
      return; // cannot see the plan — hand out nothing rather than double a slot
    }
    takenByKind.set(
      kind,
      ((takenData ?? []) as Array<{ scheduled_for: string | null }>)
        .map((r) => (r.scheduled_for ? new Date(r.scheduled_for) : null))
        .filter((d): d is Date => d !== null && !Number.isNaN(d.getTime())),
    );
  }

  for (const row of unscheduled) {
    const kind = reslotKind(row);
    const takenSlots = takenByKind.get(kind) ?? [];
    const floor = new Date(
      Math.max(
        now.getTime(),
        row.publish_after ? new Date(row.publish_after).getTime() : 0,
        row.hold_until ? new Date(row.hold_until).getTime() : 0,
      ),
    );
    // The one-post-per-slot UNIQUE index decides a race with a concurrent flush: a refused write (23505) means the
    // slot is taken, so claimFreeSlot moves on to the next free one.
    await claimFreeSlot(kind, takenSlots, floor, async (slot) => {
      const { error } = await admin
        .from('social_posts')
        .update({ scheduled_for: slot.toISOString(), slot: kind, updated_at: now.toISOString() })
        .eq('post_id', row.post_id)
        .eq('status', 'scheduled')
        .is('scheduled_for', null);
      if (!error) return 'ok';
      if (error.code === '23505') return 'taken';
      logQueryError('runSocialFlush (assign slot)', error, { post_id: row.post_id });
      return 'error';
    });
  }
}

/** One platform's stamped result for platform_results.{facebook,instagram,tiktok}. */
type PlatformLeg = {
  status: 'published' | 'failed';
  external_id: string | null;
  post_url?: string | null;
  posted_at: string | null;
  error: string | null;
  /** Facebook multi-photo only: unpublished uploads the clean-up could not delete after a failed post. */
  cleanup_failures?: Array<{ photo_id: string; error: string }>;
  /** Facebook only: the first comment under the post, and the pin (the Graph API cannot pin: always by hand). */
  first_comment?: {
    status: 'posted' | 'failed';
    comment_id: string | null;
    pin: 'pin by hand';
    error: string | null;
  };
};

/** Short TikTok post title — the internal title, else the first body line; the
 *  full body carries as the caption. The adapter clamps to ≤90 chars. */
function tiktokTitle(post: PostRow): string {
  const fromTitle = post.title?.trim();
  if (fromTitle) return fromTitle;
  const firstLine = (post.body ?? '').split('\n').find((l) => l.trim().length > 0)?.trim();
  return firstLine ?? 'Setnayan';
}

// ─────────────────────────────────────────────────────────────────────────────
// Dispatch: publish due rows to every enabled+configured platform (Facebook,
// Instagram, and/or TikTok). Per-row claim (scheduled → publishing, conditional
// UPDATE … RETURNING) means a concurrent flush can never double-post; per-row
// try/catch means one bad row never kills the batch.
//
// Phase B: every post carries a branded 1080×1080 SQUARE card. `effectiveMedia`
// is the post's own media_url (evergreen items / announcements may set one — it
// WINS) or, failing that, the public on-the-fly card URL. Passing it to
// Facebook upgrades the post from text/link to a photo; Instagram requires it
// (no text-only posts).
//
// Phase C: TikTok posts the 9:16 STORY card (1080×1920) as a Photo Mode post.
// `tiktokMedia` is the post's own media_url or, failing that, the STORY card
// URL (?format=story). The TikTok leg only runs when targets.tiktok — i.e.
// tiktok_enabled AND the account token is present (the audit-gated state).
//
// The row is 'published' if ANY platform leg succeeds, else 'failed'; consent /
// vendor stamps use the first successful permalink, Facebook preferred (TikTok
// returns none synchronously, so it never wins the stamp).
// ─────────────────────────────────────────────────────────────────────────────
async function dispatchDuePosts(
  admin: AdminClient,
  now: Date,
  targets: { facebook: boolean; instagram: boolean; tiktok: boolean },
): Promise<void> {
  const nowIso = now.toISOString();
  const { data: dueData, error: dueErr } = await admin
    .from('social_posts')
    .select(
      'post_id, source_type, source_ref, title, body, media_url, link_url, publish_after, hold_until, scheduled_for, status, platform_results, slot, first_comment, media_urls',
    )
    .eq('status', 'scheduled')
    .lte('scheduled_for', nowIso)
    .or(`publish_after.is.null,publish_after.lte.${nowIso}`)
    .or(`hold_until.is.null,hold_until.lte.${nowIso}`)
    .order('scheduled_for', { ascending: true })
    .limit(DISPATCH_BATCH_SIZE);
  if (dueErr) {
    logQueryError('runSocialFlush (due scan)', dueErr);
    return;
  }
  const due = (dueData ?? []) as PostRow[];

  for (const post of due) {
    // Never outside a slot (owner 2026-11-28): only a row inside its slot's open hour goes out. The slot pass at
    // the top of this flush has already re-slotted anything missed or off-slot.
    if (slotVerdict(post, now) !== 'publish') continue;
    try {
      // Social follow-through #2 — recap re-post GATE (dispatch half). A recap
      // post must NEVER go out when the couple opted out (recap_social_optout_at)
      // OR the event site isn't effectively public. Compose has the same gate;
      // this catches an opt-out / visibility flip that happened AFTER compose.
      // Pull it (scheduled → pulled) so it also stops re-appearing as due.
      //
      // Lane S (2026-11-10) — the badge post's gate, dispatch half: a shop that
      // was unlisted, turned demo, moved to an internal owner or opted out of
      // social features AFTER its badge post was composed is pulled, not posted.
      if (!(await shareGatePasses(admin, post))) {
        const { error: pullErr } = await admin
          .from('social_posts')
          .update({ status: 'pulled', updated_at: new Date().toISOString() })
          .eq('post_id', post.post_id)
          .eq('status', 'scheduled');
        if (pullErr) logQueryError('runSocialFlush (pull on closed gate)', pullErr, { post_id: post.post_id });
        continue;
      }

      // Claim — only the flush that flips scheduled → publishing owns the row.
      const { data: claimed, error: claimErr } = await admin
        .from('social_posts')
        .update({ status: 'publishing', updated_at: new Date().toISOString() })
        .eq('post_id', post.post_id)
        .eq('status', 'scheduled')
        .select('post_id');
      if (claimErr) {
        logQueryError('runSocialFlush (row claim)', claimErr, { post_id: post.post_id });
        continue;
      }
      if (!claimed || claimed.length === 0) continue; // another flush owns it

      // The post's own media (evergreen/announcement) WINS; otherwise the
      // branded on-the-fly card. Both platforms get the same image.
      const effectiveMedia = post.media_url || socialCardUrl(post.post_id);

      const legs: Record<string, PlatformLeg> = {};
      // Facebook permalink is preferred for the consent/vendor stamps; track
      // both so we can fall back to Instagram's.
      let fbUrl: string | null = null;
      let igUrl: string | null = null;

      if (targets.facebook) {
        const fb = await postToFacebookPage({
          message: post.body,
          linkUrl: post.link_url,
          mediaUrl: effectiveMedia,
          // 2+ photos post together, in order, or not at all; Instagram and TikTok take media_url (the first).
          mediaUrls: post.media_urls,
        });
        if (fb.ok) {
          fbUrl = fb.postUrl;
          legs.facebook = {
            status: 'published',
            external_id: fb.externalId,
            post_url: fb.postUrl,
            posted_at: new Date().toISOString(),
            error: null,
          };
          // The library's "Pinned first comment", right after the post. The Graph API cannot pin, so the row
          // says "pin by hand" either way; a failed comment never fails the post.
          const firstComment = post.first_comment?.trim();
          if (firstComment) {
            const comment = await commentOnFacebookPost(fb.externalId, firstComment);
            legs.facebook.first_comment = comment.ok
              ? { status: 'posted', comment_id: comment.commentId, pin: 'pin by hand', error: null }
              : { status: 'failed', comment_id: null, pin: 'pin by hand', error: comment.error };
          }
        } else {
          legs.facebook = {
            status: 'failed',
            external_id: null,
            posted_at: null,
            error: fb.error,
            ...(fb.cleanupFailures && fb.cleanupFailures.length > 0
              ? { cleanup_failures: fb.cleanupFailures }
              : {}),
          };
        }
      }

      const other = await otherPlatformLegs(post, targets, effectiveMedia);
      Object.assign(legs, other.legs);
      igUrl = other.igUrl;

      const stampedAt = new Date().toISOString();
      const anyOk = Object.values(legs).some((l) => l.status === 'published');
      // Prefer Facebook's permalink for the source stamps, else Instagram's.
      const primaryUrl = fbUrl ?? igUrl;

      const { error: stampErr } = await admin
        .from('social_posts')
        .update({
          status: anyOk ? 'published' : 'failed',
          platform_results: { ...post.platform_results, ...legs },
          updated_at: stampedAt,
        })
        .eq('post_id', post.post_id);
      if (stampErr) logQueryError('runSocialFlush (record dispatch)', stampErr, { post_id: post.post_id });

      // Side-effects back onto the source substrate — same stamps the manual
      // Social Queue actions write, guarded (IS NULL) so a manual stamp wins.
      // Only on a successful publish, and only with a real permalink.
      if (anyOk && primaryUrl) await stampSource(admin, post, primaryUrl, stampedAt);
    } catch (err) {
      // One bad row must never kill the flush — stamp it failed and move on.
      logQueryError('runSocialFlush (dispatch row)', err, { post_id: post.post_id });
      const message =
        err instanceof Error ? err.message.slice(0, 500) : 'Unknown dispatch error';
      await admin
        .from('social_posts')
        .update({
          status: 'failed',
          platform_results: {
            ...post.platform_results,
            dispatch: { status: 'failed', external_id: null, posted_at: null, error: message },
          },
          updated_at: new Date().toISOString(),
        })
        .eq('post_id', post.post_id)
        .eq('status', 'publishing');
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared: filter a candidate list down to those WITHOUT an existing
// social_posts row for (source_type, ref). The partial-unique index is the
// hard guarantee; this pre-filter just avoids hammering it with conflicting
// inserts every flush. ('pulled' rows DO block re-compose here even though
// the index exempts them — a deliberate pull shouldn't resurrect next flush.)
// ─────────────────────────────────────────────────────────────────────────────
async function withoutExistingPosts<T>(
  admin: AdminClient,
  sourceType: PostRow['source_type'],
  candidates: T[],
  refOf: (candidate: T) => string,
): Promise<T[]> {
  const refs = candidates.map(refOf);
  const { data, error } = await admin
    .from('social_posts')
    .select('source_ref')
    .eq('source_type', sourceType)
    .in('source_ref', refs);
  if (error) {
    logQueryError('runSocialFlush (existing posts lookup)', error, { source_type: sourceType });
    return []; // can't tell what exists — compose nothing rather than duplicate
  }
  const existing = new Set(
    ((data ?? []) as Array<{ source_ref: string }>).map((r) => r.source_ref),
  );
  return candidates.filter((c) => !existing.has(refOf(c)));
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared by dispatch (publish now) and the Facebook settle (a post Facebook
// published on its own clock): the share gate, the other platforms' legs and
// the stamps back onto the source.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The recap and badge gates, asked again at hand-off and dispatch: a recap whose couple opted out or whose event
 * site is no longer public, or a badge whose shop was unlisted, turned demo, moved to an internal owner or opted out
 * of social features, is pulled, not posted. Every other source has no later gate.
 */
async function shareGatePasses(admin: AdminClient, post: Pick<PostRow, 'source_type' | 'source_ref'>): Promise<boolean> {
  if (post.source_type === 'event_recap') return isRecapSocialShareAllowed(admin, post.source_ref);
  if (post.source_type === 'supplier_badge') return isBadgeSocialShareAllowed(admin, vendorIdFromBadgeRef(post.source_ref));
  return true;
}

/** Instagram and TikTok legs for one post (Facebook is handled by its caller). Never throws on a platform failure. */
async function otherPlatformLegs(
  post: PostRow,
  targets: { instagram: boolean; tiktok: boolean },
  effectiveMedia: string,
): Promise<{ legs: Record<string, PlatformLeg>; igUrl: string | null }> {
  const legs: Record<string, PlatformLeg> = {};
  let igUrl: string | null = null;
  if (targets.instagram) {
    const ig = await postToInstagramFeed({
      imageUrl: effectiveMedia,
      caption: post.body,
    });
    if (ig.ok) {
      igUrl = ig.postUrl;
      legs.instagram = {
        status: 'published',
        external_id: ig.externalId,
        post_url: ig.postUrl,
        posted_at: new Date().toISOString(),
        error: null,
      };
    } else {
      legs.instagram = {
        status: 'failed',
        external_id: null,
        posted_at: null,
        error: ig.error,
      };
    }
  }

  if (targets.tiktok) {
    // TikTok Photo Mode posts the 9:16 STORY card. Same media-precedence
    // rule (the post's own media WINS), but the fallback is the STORY card.
    // Title is a short derive (post.title or the first body line); the
    // caption is the full body. No synchronous permalink (async publish).
    const tiktokMedia = post.media_url || socialCardUrl(post.post_id, 'story');
    const tt = await postPhotoToTikTok({
      imageUrl: tiktokMedia,
      title: tiktokTitle(post),
      caption: post.body,
    });
    if (tt.ok) {
      legs.tiktok = {
        status: 'published',
        external_id: tt.externalId,
        post_url: tt.postUrl,
        posted_at: new Date().toISOString(),
        error: null,
      };
    } else {
      legs.tiktok = {
        status: 'failed',
        external_id: null,
        posted_at: null,
        error: tt.error,
      };
    }
  }

  return { legs, igUrl };
}

/** Stamp the source once a post is out — the same stamps the manual Social Queue actions write; a manual one wins. */
async function stampSource(admin: AdminClient, post: Pick<PostRow, 'source_type' | 'source_ref'>, primaryUrl: string, stampedAt: string): Promise<void> {
  if (post.source_type === 'couple_creation') {
    const { error } = await admin
      .from('marketing_share_consents')
      .update({ posted_at: stampedAt, post_url: primaryUrl, updated_at: stampedAt })
      .eq('consent_id', post.source_ref)
      .is('posted_at', null);
    if (error) logQueryError('runSocialFlush (stamp consent posted)', error, { consent_id: post.source_ref });
  } else if (post.source_type === 'vendor_feature') {
    const { error } = await admin
      .from('vendor_profiles')
      .update({ social_featured_at: stampedAt, social_post_url: primaryUrl, updated_at: stampedAt })
      .eq('vendor_profile_id', post.source_ref)
      .is('social_featured_at', null);
    if (error) logQueryError('runSocialFlush (stamp vendor featured)', error, { vendor_profile_id: post.source_ref });
  }
}

/** A recap or badge post already on Facebook's schedule whose share gate has since closed is taken back and pulled. */
async function regateScheduledOnFacebook(admin: AdminClient, now: Date): Promise<void> {
  const { data, error } = await admin
    .from('social_posts')
    .select('post_id, source_type, source_ref, facebook_post_id, platform_results')
    .eq('status', 'scheduled_on_fb')
    .in('source_type', ['event_recap', 'supplier_badge'])
    .gte('scheduled_for', now.toISOString())
    .limit(50);
  if (error) {
    logQueryError('runSocialFlush (re-gate scheduled on Facebook)', error);
    return;
  }
  for (const row of (data ?? []) as Array<{
    post_id: string;
    source_type: PostRow['source_type'];
    source_ref: string;
    facebook_post_id: string | null;
    platform_results: Record<string, unknown> | null;
  }>) {
    if (await shareGatePasses(admin, row)) continue;
    const res = await withdrawFromFacebook(admin, row, facebookOps, 'pulled');
    if (!res.ok) logQueryError('runSocialFlush (re-gate withdraw)', new Error(res.error), { post_id: row.post_id });
  }
}
