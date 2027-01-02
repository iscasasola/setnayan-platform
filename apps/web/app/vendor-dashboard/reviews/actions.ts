'use server';

import { shopPath } from '@/lib/shop-address';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { submitVendorReply, flagReviewAsFake, VENDOR_REPLY_MAX_CHARS, type ReplyOutcome } from '@/lib/reviews';
import { resolveShopPageEditor } from '@/lib/shop-page-edit.server';
import { REPLY_NOT_POSTED, REVIEWS_ARE_ANSWERED_BY, SHOP_PAGE_NOT_YOURS, SHOP_PAGE_OTHER_SHOP } from '@/lib/shop-page-editor';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { emitNotification } from '@/lib/notification-emit';
import { submitGuestReviewReply } from '@/lib/guest-reviews';

type ReplyAnswer = { status: 'error'; message: string } | undefined;
const no = (message: string): ReplyAnswer => ({ status: 'error', message });

async function requireVendorProfile(supabase: Awaited<ReturnType<typeof createClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) throw new Error('Supplier profile not found.');
  return { user, profile };
}

/**
 * Post the shop's one reply to a review: the owner or a Shop Manager, for the shop they work in. The DB trigger stamps
 * vendor_reply_at and locks the reply; the rule on the table holds who may.
 *
 * 💬 `kind=guest` — the reply to a GUEST review (owner, 6 Nov · prototype § 9): one public reply, final once posted,
 * the same rule as the hosts'. Folded into this one action (not a second export) to hold the server-action budget
 * (`scripts/lint-server-action-budget.mjs`); it goes through `vendor_guest_review_reply`, never vendor_reviews.
 */
export async function postVendorReply(formData: FormData): Promise<ReplyAnswer> {
  const reviewId = formData.get('review_id');
  const reply = formData.get('reply');
  if (typeof reviewId !== 'string' || typeof reply !== 'string') {
    throw new Error('Invalid input');
  }
  if (formData.get('kind') === 'guest') {
    await postGuestReviewReply(reviewId, reply);
    return undefined;
  }
  /*
    WHERE THE REPLY WAS WRITTEN. The Answers Desk (`/vendor-dashboard`) takes
    this answer on the row now, so revalidating only the Reviews page would leave
    the answered review sitting on the desk still asking to be answered.
    🔒 The posted value is never trusted as a path: it selects a REVALIDATION
    TARGET from a fixed pair. An attacker-supplied string cannot reach
    revalidatePath, and there is no redirect here at all.
  */
  const answeredOnTheDesk = formData.get('return_to') === '/vendor-dashboard';

  const text = reply.trim();
  if (text.length === 0 || text.length > VENDOR_REPLY_MAX_CHARS) return no(`A reply is 1 to ${VENDOR_REPLY_MAX_CHARS} characters.`);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const by = await resolveShopPageEditor(supabase, user.id);
  if (!by.ok) return no(by.error === SHOP_PAGE_NOT_YOURS ? REVIEWS_ARE_ANSWERED_BY : by.error);
  if (!by.manages) return no(REVIEWS_ARE_ANSWERED_BY);

  let outcome: ReplyOutcome;
  try {
    outcome = await submitVendorReply(supabase, by.vendorProfileId, reviewId, text);
  } catch (e) {
    console.error('[vendor-reviews] reply failed:', e);
    return no(REPLY_NOT_POSTED);
  }
  if (!outcome.posted) {
    // The page isn't drawn again here: the sentence and what was typed stay where the press was.
    if (outcome.otherShop) return no(SHOP_PAGE_OTHER_SHOP);
    return no(outcome.standing ? `Already answered: “${outcome.standing}”` : REPLY_NOT_POSTED);
  }

  // Cross-account signal (Phase B · 2026-06-19): tell the client about the reply, once, from the row that changed.
  // Best-effort — never blocks the reply that already saved. An anonymized reviewer (ON DELETE SET NULL) is skipped.
  try {
    if (outcome.coupleUserId) {
      const { data: shop } = await supabase.from('vendor_profiles').select('business_name').eq('vendor_profile_id', by.vendorProfileId).maybeSingle();
      const vendorName = (shop as { business_name?: string | null } | null)?.business_name?.trim() || 'A supplier';
      await emitNotification({
        userId: outcome.coupleUserId,
        type: 'vendor_review_reply',
        title: `${vendorName} replied to your review`,
        body: 'A supplier responded to the review you left. Open it to read their reply.',
        relatedUrl: outcome.eventId ? `/dashboard/${outcome.eventId}/vendors` : '/dashboard',
      });
    }
  } catch (e) {
    console.error('[vendor-reviews] reply notify failed:', e);
  }

  // 💬 Replies are written in place on Shop › Page › Reviews and stories (owner 2026-11-06) — `/reviews` only forwards.
  revalidatePath('/vendor-dashboard/website');
  if (answeredOnTheDesk) revalidatePath('/vendor-dashboard');
  return undefined;
}

/**
 * Vendor flags a review as fake/disputed, routing it to the HQ fake-flag
 * queue in /admin/reviews. A vendor can only flag a review once (unique
 * constraint surfaces a clear user-facing message on duplicates).
 */
export async function submitFlagAsFake(formData: FormData) {
  const reviewId = formData.get('review_id');
  const reason = formData.get('reason');
  if (typeof reviewId !== 'string' || typeof reason !== 'string' || !reason.trim()) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const { profile } = await requireVendorProfile(supabase);
  await flagReviewAsFake(supabase, reviewId, profile.vendor_profile_id, reason);

  revalidatePath('/vendor-dashboard/website');
}

/** The guest-review half of `postVendorReply` (`kind=guest`). Not exported: one route, two kinds. */
async function postGuestReviewReply(reviewId: string, reply: string) {
  const supabase = await createClient();
  const { profile } = await requireVendorProfile(supabase);
  const posted = await submitGuestReviewReply(supabase, reviewId, reply);
  if (!posted.ok) throw new Error(posted.message);

  revalidatePath('/vendor-dashboard/website');
  if (profile.business_slug) revalidatePath(`${shopPath(profile.business_slug)}`);
}
