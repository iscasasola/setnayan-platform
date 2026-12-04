'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { OWNER_POST_SLOT, nextFreeSlot, postNowSlot } from '@/lib/social/governor';
import { editPost, movePost, pullPost, setPostPhoto, withdrawAllWithin } from '@/lib/social/fb-queue';
import { facebookOps } from '@/lib/social/facebook';
import { runSocialFlush } from '@/lib/social/flush';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { R2_BUCKETS } from '@/lib/r2';
import { publicUrlForStoredAsset } from '@/lib/uploads';
import { isPostableImageUrl } from '@/lib/social/facebook-request';
import { SOCIAL_PHOTO_ROOT } from '@/lib/upload-prefix-tenancy';

/**
 * Server actions backing the admin Social Queue (Social Sharing & Featuring
 * Program — corpus `03_Strategy/Social_Sharing_Program_2026-06-12.md` +
 * migrations 20261203000000_social_sharing_program +
 * 20261204000000_social_autopublish).
 *
 * Two generations of actions live here:
 *
 * MANUAL stamps (the original queue — the team copies a drafted caption to
 * the Facebook page by hand, then stamps the row so it leaves the queue):
 *   • markConsentPosted    — couple-creation card posted (posted_at + url)
 *   • markConsentTakenDown — revoked-after-posting take-down done (24h SLA)
 *   • markVendorFeatured   — vendor verification feature posted
 *
 * AUTO-PUBLISH controls (Phase A — § 8 / § 8.3b, lib/social/flush.ts):
 *   • updatePublishSettings — master switch + per-platform toggles
 *   • pullSocialPost        — pull a scheduled/failed post from the queue
 *   • postSocialPostNow     — clear the hold, schedule now, flush;
 *                             op=move / op=swap: the queue's "Move…" (owner 29 Nov 2026) — one export, no new route
 *   • retrySocialPost       — failed → scheduled, due immediately
 *   • updateSocialPostBody  — edit title/body while still scheduled;
 *                             op=photo: the queue's "Add photo" (owner 29 Nov 2026) — one export, no new route
 *   • createAnnouncement    — hand-written post at the next governor slot
 *   • saveEvergreenItem     — curate the evergreen content pool
 *
 * Single-admin authority per 0023 § 4.3 — same requireAdmin gate as
 * app/admin/verify/actions.ts.
 */

type AdminUser = { user_id: string };

async function requireAdmin(): Promise<AdminUser> {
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
  return { user_id: user.id };
}

function readFormString(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Optional post URL — keep only plausible http(s) links, else NULL. */
function readPostUrl(formData: FormData): string | null {
  const raw = readFormString(formData, 'post_url');
  if (!raw) return null;
  return /^https?:\/\//i.test(raw) ? raw.slice(0, 2000) : null;
}

/** Couple-creation card was posted to the Facebook page. */
export async function markConsentPosted(formData: FormData) {
  await requireAdmin();
  const consentId = readFormString(formData, 'consent_id');
  if (!consentId) {
    return redirect('/admin/studio?tab=social-queue&error=Missing+consent');
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('marketing_share_consents')
    .update({
      posted_at: new Date().toISOString(),
      post_url: readPostUrl(formData),
      updated_at: new Date().toISOString(),
    })
    .eq('consent_id', consentId)
    .is('posted_at', null);

  if (error) {
    return redirect(
      `/admin/studio?tab=social-queue&error=${encodeURIComponent(error.message)}`,
    );
  }
  revalidatePath('/admin/social-queue');
  redirect('/admin/studio?tab=social-queue&posted=1');
}

/** Revoked-after-posting take-down completed (24-hour SLA). */
export async function markConsentTakenDown(formData: FormData) {
  await requireAdmin();
  const consentId = readFormString(formData, 'consent_id');
  if (!consentId) {
    return redirect('/admin/studio?tab=social-queue&error=Missing+consent');
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('marketing_share_consents')
    .update({
      taken_down_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('consent_id', consentId)
    .is('taken_down_at', null);

  if (error) {
    return redirect(
      `/admin/studio?tab=social-queue&error=${encodeURIComponent(error.message)}`,
    );
  }
  revalidatePath('/admin/social-queue');
  redirect('/admin/studio?tab=social-queue&taken_down=1');
}

/** Vendor verification feature was posted — vendor leaves the queue forever. */
export async function markVendorFeatured(formData: FormData) {
  await requireAdmin();
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) {
    return redirect('/admin/studio?tab=social-queue&error=Missing+vendor');
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('vendor_profiles')
    .update({
      social_featured_at: new Date().toISOString(),
      social_post_url: readPostUrl(formData),
      updated_at: new Date().toISOString(),
    })
    .eq('vendor_profile_id', vendorProfileId)
    .is('social_featured_at', null);

  if (error) {
    return redirect(
      `/admin/studio?tab=social-queue&error=${encodeURIComponent(error.message)}`,
    );
  }
  revalidateShopPage(vendorProfileId);
  revalidatePath('/admin/social-queue');
  redirect('/admin/studio?tab=social-queue&vendor_posted=1');
}

// ═══════════════════════════════════════════════════════════════════════════
// Auto-publish controls (Phase A — migration 20261204000000_social_autopublish)
// ═══════════════════════════════════════════════════════════════════════════

/** Optional http(s) URL form field — plausible links only, else NULL. */
function readHttpUrl(formData: FormData, key: string): string | null {
  const raw = readFormString(formData, key);
  if (!raw) return null;
  return /^https?:\/\//i.test(raw) ? raw.slice(0, 2000) : null;
}

function failRedirect(message: string): never {
  redirect(`/admin/studio?tab=social-queue&error=${encodeURIComponent(message)}`);
}

/**
 * 🤝 HAND IT OVER IN THE SAME STEP (owner 30 Nov 2026). Whatever puts a post on a slot (Move, Add photo, Retry, a new
 * announcement) leaves it waiting in our queue; only the flush hands it to Facebook. On 29 Nov a moved post sat until
 * the next visit and missed its hour. So the step that moved it clears the 10-minute throttle and runs the flush right
 * after the response: the hand-over never waits for a visitor. Never throws (runSocialFlush swallows its own errors).
 */
async function handOverNow(admin: ReturnType<typeof createAdminClient>): Promise<void> {
  const { error } = await admin.from('social_publish_settings').update({ last_flush_at: null }).eq('id', true);
  if (error) console.error('[social] clearing the flush throttle after a move failed', error);
  after(() => runSocialFlush().catch(() => {}));
}

function okRedirect(flag: string, extra: Record<string, string> = {}): never {
  revalidatePath('/admin/social-queue');
  const more = Object.entries(extra).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('');
  redirect(`/admin/studio?tab=social-queue&${flag}=1${more}`);
}

/**
 * Master switch + per-platform toggles. autopublish_enabled ships FALSE —
 * the owner flips it here once the Meta env vars are pasted. Checkbox forms:
 * include ALL four checkboxes in the form (unchecked = off).
 */
export async function updatePublishSettings(formData: FormData) {
  await requireAdmin();
  const admin = createAdminClient();
  const autopublish = formData.get('autopublish_enabled') === 'on';
  const facebook = formData.get('facebook_enabled') === 'on';
  const { error } = await admin
    .from('social_publish_settings')
    .update({
      autopublish_enabled: autopublish,
      facebook_enabled: facebook,
      instagram_enabled: formData.get('instagram_enabled') === 'on',
      tiktok_enabled: formData.get('tiktok_enabled') === 'on',
      updated_at: new Date().toISOString(),
      // Flush right away (owner 2026-11-28): turning autopublish or Facebook OFF must take back the posts already
      // waiting on Facebook's schedule now, not after the 10-minute throttle; turning it ON hands the week over.
      last_flush_at: null,
    })
    .eq('id', true);
  if (error) failRedirect(error.message);

  // 🛑 THE SWITCH NEVER ENDS ON THE ERROR PAGE (owner 29 Nov 2026: Autopublish OFF saved, then the page fell to
  // "Something on our end didn't work"). The save above is the switch; what follows is follow-up work on Facebook,
  // and it may be slow (each Graph call can take 15 s) or refused (a post already deleted by hand in Meta). So:
  //   • turning OFF takes the posts back HERE, inside a time budget, and never throws — any post it could not take
  //     back is named on the page (the queue shows it "Held by Facebook" with Autopublish off);
  //   • the rest of the flush (and, turning ON, the week's hand-over) runs AFTER the response, where a slow Facebook
  //     can no longer turn a saved switch into an error screen.
  let left = 0;
  if (!autopublish || !facebook) {
    try {
      left = (await withdrawAllWithin(admin, new Date(), facebookOps, { budgetMs: WITHDRAW_BUDGET_MS })).left.length;
    } catch (err) {
      console.error('[social] taking posts back from Facebook after the switch failed', err);
      left = -1;
    }
  }
  after(() => runSocialFlush().catch(() => {}));
  okRedirect('settings_saved', left === 0 ? {} : { left_on_fb: left < 0 ? 'some' : String(left) });
}

/** How long the switch itself spends taking posts back from Facebook before it answers; the flush does the rest. */
const WITHDRAW_BUDGET_MS = 20_000;

/**
 * Pull a post from the queue — scheduled, failed, or already on Facebook's schedule, where it is deleted on Facebook
 * FIRST (owner 2026-11-28); if Facebook refuses, nothing changes and the reason is shown. Published posts go through
 * the manual take-down lane instead; pulled is terminal and the sweep won't recompose it.
 */
export async function pullSocialPost(formData: FormData) {
  await requireAdmin();
  const postId = readFormString(formData, 'post_id');
  if (!postId) failRedirect('Missing post');

  const res = await pullPost(createAdminClient(), postId, facebookOps);
  if (!res.ok) failRedirect(res.error);
  okRedirect('pulled');
}

/**
 * Post now — clears the 48h pull window and puts the post on the slot open
 * right now (08:00 · 14:00 · 20:00 Manila, for its hour) if no post holds it,
 * else the next free 14:00: nothing posts outside a slot (owner 2026-11-28,
 * lib/social/governor.ts). Then runs a flush so an open slot dispatches in
 * THIS request. The publish_after content gate (event_date + 7d) deliberately
 * stays: even "post now" never jumps a couple's event. The flush throttle is
 * reset first so the immediate flush isn't a no-op.
 */
export async function postSocialPostNow(formData: FormData) {
  await requireAdmin();
  const postId = readFormString(formData, 'post_id');
  if (!postId) failRedirect('Missing post');
  const op = readFormString(formData, 'op');
  if (op === 'move' || op === 'swap') return moveSocialPost(postId, op, formData);

  const admin = createAdminClient();
  const now = new Date();
  const { data: takenData, error: takenErr } = await admin
    .from('social_posts')
    .select('scheduled_for')
    .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
    .neq('post_id', postId)
    .gte('scheduled_for', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString());
  if (takenErr) failRedirect(takenErr.message);
  const target = postNowSlot(
    ((takenData ?? []) as Array<{ scheduled_for: string | null }>).map((r) => r.scheduled_for),
    now,
  );
  const { data, error } = await admin
    .from('social_posts')
    .update({
      hold_until: null,
      scheduled_for: target.at.toISOString(),
      slot: target.slot,
      updated_at: now.toISOString(),
    })
    .eq('post_id', postId)
    .eq('status', 'scheduled')
    .select('post_id');
  if (error) failRedirect(error.message);
  if (!data || data.length === 0) failRedirect('Post is not in a schedulable state.');

  // Reset the flush throttle so the explicit flush below claims immediately; it hands the post to Facebook (or posts
  // it, when its slot is open) in THIS request. runSocialFlush never throws.
  await admin
    .from('social_publish_settings')
    .update({ last_flush_at: null })
    .eq('id', true);
  await runSocialFlush();
  okRedirect('posted_now');
}

/** Failed → scheduled with no slot: the next flush hands it the next free 14:00 (owner 2026-11-28). */
export async function retrySocialPost(formData: FormData) {
  await requireAdmin();
  const postId = readFormString(formData, 'post_id');
  if (!postId) failRedirect('Missing post');

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('social_posts')
    .update({
      status: 'scheduled',
      scheduled_for: null,
      updated_at: new Date().toISOString(),
    })
    .eq('post_id', postId)
    .eq('status', 'failed')
    .select('post_id');
  if (error) failRedirect(error.message);
  if (!data || data.length === 0) failRedirect('Only failed posts can be retried.');
  await handOverNow(admin);
  okRedirect('retried');
}

/**
 * Edit title/body before the post goes out. A post already on Facebook's schedule is edited on Facebook FIRST
 * (owner 2026-11-28); if Facebook refuses, nothing changes and the reason is shown.
 */
export async function updateSocialPostBody(formData: FormData) {
  await requireAdmin();
  const postId = readFormString(formData, 'post_id');
  if (!postId) failRedirect('Missing post');
  if (readFormString(formData, 'op') === 'photo') return addSocialPostPhoto(postId, formData);
  const body = readFormString(formData, 'body');
  if (!body) failRedirect('The post body cannot be empty.');

  const res = await editPost(createAdminClient(), postId, { title: readFormString(formData, 'title'), body }, facebookOps);
  if (!res.ok) failRedirect(res.error);
  okRedirect('body_saved');
}

/**
 * 🔀 "Move…" on the Social queue (owner 29 Nov 2026) — reached through `postSocialPostNow` with `op`, NOT a new export:
 * server actions sit at their route budget (scripts/lint-server-action-budget.mjs). `op=move` + `to` (an ISO slot
 * instant) puts the post on a free slot; `op=swap` + `with` (a post id) trades slots. The rules are the governor's
 * (lib/social/governor.ts `moveTargetRefusal` / `swapRefusal`), the Facebook side is `movePost` (lib/social/fb-queue.ts):
 * a post Facebook holds is taken back first and handed over again by the normal flush.
 */
async function moveSocialPost(postId: string, op: 'move' | 'swap', formData: FormData): Promise<never> {
  let res: Awaited<ReturnType<typeof movePost>>;
  if (op === 'move') {
    const at = new Date(readFormString(formData, 'to'));
    if (Number.isNaN(at.getTime())) failRedirect('Pick a slot to move it to.');
    res = await movePost(createAdminClient(), postId, { kind: 'slot', at }, facebookOps);
  } else {
    const withPostId = readFormString(formData, 'with');
    if (!withPostId) failRedirect('Pick a post to swap with.');
    res = await movePost(createAdminClient(), postId, { kind: 'swap', withPostId }, facebookOps);
  }
  if (!res.ok) failRedirect(res.error);
  await handOverNow(createAdminClient());
  okRedirect('moved', { at: postId });
}

/**
 * 🖼 "Add photo" on the Social queue (owner 29 Nov 2026) — reached through `updateSocialPostBody` with `op=photo`, NOT
 * a new export (route budget). The file itself went straight to R2 through the shared presign route (`/api/upload`,
 * media bucket, the admin-only `social-posts/` folder); this receives only its key, checks it is that post's folder,
 * and stores the public URL Facebook fetches. `setPostPhoto` takes a post Facebook holds back first.
 */
async function addSocialPostPhoto(postId: string, formData: FormData): Promise<never> {
  const key = readFormString(formData, 'media_key');
  if (!key.startsWith(`${SOCIAL_PHOTO_ROOT}/${postId}/`) || key.includes('..')) failRedirect('That photo upload is not for this post.');
  let url: string | null = null;
  try {
    url = publicUrlForStoredAsset(`r2://${R2_BUCKETS.media}/${key}`);
  } catch {
    url = null;
  }
  if (!url) failRedirect('Photo storage is not set up, so the photo cannot be shown to Facebook.');
  if (!isPostableImageUrl(url)) failRedirect('Facebook takes JPG, PNG, GIF or WebP photos.');
  const admin = createAdminClient();
  const res = await setPostPhoto(admin, postId, url, facebookOps);
  if (!res.ok) failRedirect(res.error);
  await handOverNow(admin);
  okRedirect('photo_added', { at: postId });
}

/**
 * Hand-written announcement → the queue at the next governor slot (§ 8.3b —
 * announcements publish at the next slot, no hold window). source_ref is a
 * fresh UUID so the (source_type, source_ref) partial-unique index never
 * collides repeat announcements.
 */
export async function createAnnouncement(formData: FormData) {
  const { user_id } = await requireAdmin();
  const body = readFormString(formData, 'body');
  if (!body) failRedirect('Announcement body is required.');

  const admin = createAdminClient();

  // Same taken-slot assembly as the flush's governor pass: everything
  // scheduled or published with a slot in the last 24h or the future.
  const now = new Date();
  const takenCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const { data: takenData, error: takenErr } = await admin
    .from('social_posts')
    .select('scheduled_for')
    .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
    .gte('scheduled_for', takenCutoff);
  if (takenErr) failRedirect(takenErr.message);
  const takenSlots = ((takenData ?? []) as Array<{ scheduled_for: string | null }>)
    .map((r) => (r.scheduled_for ? new Date(r.scheduled_for) : null))
    .filter((d): d is Date => d !== null && !Number.isNaN(d.getTime()));

  const { error } = await admin.from('social_posts').insert({
    source_type: 'announcement',
    source_ref: crypto.randomUUID(),
    title: readFormString(formData, 'title'),
    body,
    media_url: readHttpUrl(formData, 'media_url'),
    link_url: readHttpUrl(formData, 'link_url'),
    // The owner's own post takes the 18:00 boost slot (owner 2026-11-30: "a slot for … boost").
    scheduled_for: nextFreeSlot(OWNER_POST_SLOT, takenSlots, now).toISOString(),
    slot: OWNER_POST_SLOT,
    created_by: user_id,
  });
  if (error) failRedirect(error.message);
  await handOverNow(admin);
  okRedirect('announcement_created');
}

/**
 * Curate the evergreen pool — insert (no item_id) or update (item_id set,
 * including the is_active toggle). The flush's content floor reposts the
 * least-recently-used active item when the page goes quiet.
 */
export async function saveEvergreenItem(formData: FormData) {
  await requireAdmin();
  const itemId = readFormString(formData, 'item_id');
  const title = readFormString(formData, 'title');
  const body = readFormString(formData, 'body');
  if (!title || !body) failRedirect('Evergreen items need a title and a body.');

  const admin = createAdminClient();
  const fields = {
    title,
    body,
    media_url: readHttpUrl(formData, 'media_url'),
    link_url: readHttpUrl(formData, 'link_url'),
    is_active: formData.get('is_active') === 'on',
    updated_at: new Date().toISOString(),
  };
  const { error } = itemId
    ? await admin.from('social_evergreen_items').update(fields).eq('item_id', itemId)
    : await admin.from('social_evergreen_items').insert(fields);
  if (error) failRedirect(error.message);
  okRedirect('evergreen_saved');
}
