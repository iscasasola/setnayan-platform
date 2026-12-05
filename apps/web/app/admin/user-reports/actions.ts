'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { hideReportedPhoto, isSupplierOwned, type ReportedPhotoTable } from '@/lib/hide-a-reported-photo';
import { tellTheSupplierItCameDown } from '@/lib/tell-the-supplier-it-came-down';
import { deletePageCopyAfterTakedown } from '@/lib/supplier-page-notice.server';

// Shared admin gate (require-admin.ts) — identical contract to the local
// requireAdmin this file used to duplicate (login redirect · Forbidden throw).
import { requireAdminAction as requireAdmin } from '@/lib/admin/require-admin';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
// /admin/user-reports actions — moderator resolution path for the UGC report
// queue (Apple guideline 1.2 / Google Play UGC). A report can be:
//   · hidden     — hide the reported photo (papic_photos OR papic_guest_captures
//                  .hidden_at — lib/hide-a-reported-photo.ts) AND mark the report
//                  actioned.
//   · blocked    — event-scoped block of the uploading guest AND mark actioned.
//   · escalated  — leave the content up but flag the report as escalated
//                  (action_taken note) for owner/legal review. A8·F-15: the
//                  status STAYS open — it is not settled, so it stays in the
//                  Open view and the Work count until a person hides, blocks
//                  or dismisses it (it used to read "Resolved" and vanish).
//   · dismissed  — no action; status dismissed.
//
// Mirrors the requireAdmin + revalidatePath shape of app/admin/disputes/actions.ts.

// 'show' (Articles Stage 1, 2026-12-05): an anonymous post or reply HELD because it names a supplier passed its quick
// look — the hold clears and it shows, still Anonymous. Only for reason 'names_a_supplier'.
const ACTIONS = ['hide', 'block', 'escalate', 'dismiss', 'show'] as const;
type Action = (typeof ACTIONS)[number];

function isAction(v: FormDataEntryValue | null): v is Action {
  return typeof v === 'string' && (ACTIONS as readonly string[]).includes(v);
}

const ACTION_NOTE: Record<Action, string> = {
  hide: 'Content hidden by Setnayan moderator.',
  block: 'Uploader blocked (event-scoped) by Setnayan moderator.',
  escalate: 'Escalated to owner / legal review.',
  dismiss: 'Dismissed — no policy violation found.',
  show: 'Shown after a quick look by a Setnayan moderator (still Anonymous; it never counts toward the supplier).',
};

const ACTION_STATUS: Record<Action, 'open' | 'actioned' | 'dismissed'> = {
  hide: 'actioned',
  block: 'actioned',
  escalate: 'open',
  dismiss: 'dismissed',
  show: 'actioned',
};

/**
 * Resolve a UGC report. Optionally hides the reported photo and/or blocks the
 * uploading guest (event-scoped), then stamps status + action_taken + reviewer.
 */
export async function resolveReport(formData: FormData) {
  const { userId } = await requireAdmin();
  const reportId = formData.get('report_id');
  const action = formData.get('action');

  if (typeof reportId !== 'string' || reportId.length === 0) {
    throw new Error('Invalid input');
  }
  if (!isAction(action)) {
    throw new Error('Pick an action');
  }

  const admin = createAdminClient();

  // Load the report so we know the target + event.
  const { data: report, error: loadError } = await admin
    .from('user_reports')
    .select('report_id, event_id, target_type, target_id, status, reason')
    .eq('report_id', reportId)
    .maybeSingle();
  if (loadError || !report) {
    throw new Error('Report not found');
  }

  // Side effects for the content-action lanes. A 'photo' hide targets the
  // reported capture; a 'user' target means the target_id IS the guest id.
  //
  // 'chapter' targets (Storytellers council verdict 2026-07-16 · S0 seam,
  // wired in PR-D): "hide" for a chapter = UNFEATURE — atomically clear
  // showcase_featured_at + showcase_feature_rank (by public_id =
  // report.target_id) in this same action, so a hidden chapter can never ride
  // out the ISR window on /realstories. The chapter itself stays published on
  // the creator's own /u page (unpublishing a creator's own page is an
  // escalation call, not a one-click); revalidate the hub so the shelf
  // reflects the clear immediately.
  /*
    🔴 A 'photo' target is EITHER a seat photograph (papic_photos — every picture
    the Story is built from) or a guest-camera capture. This used to update
    papic_guest_captures only, so a guest's "take this down" about a story
    photograph was stamped "Content hidden" and hid nothing. The helper looks in
    both, bound to the report's event, and says which — or that it found none.
  */
  /*
    🕶 A HELD COMMENT (reason 'names_a_supplier', filed by the database, 20271378851984) is settled by Show it or Hide —
    never a bare Dismiss, which would close the report and leave the words held, unseen, for good. Show it clears the
    hold through the service role (the writer cannot); Hide takes it down like any reported article or reply.
  */
  const heldReport = report.reason === 'names_a_supplier';
  if (heldReport && action === 'dismiss') throw new Error('A held comment is settled by Show it or Hide.');
  if (action === 'show') {
    if (!heldReport || (report.target_type !== 'chapter' && report.target_type !== 'chapter_reply')) {
      throw new Error('Show it is only for a held comment.');
    }
    const table = report.target_type === 'chapter' ? 'creator_chapters' : 'creator_chapter_replies';
    const key = report.target_type === 'chapter' ? 'public_id' : 'reply_id';
    const { error: showError } = await admin
      .from(table)
      .update({ held_at: null })
      .eq(key, report.target_id as string);
    if (showError) throw new Error(showError.message);
    revalidatePath('/articles');
    revalidatePath('/articles/[slug]', 'page');
    revalidatePath('/sitemap-articles.xml');
  }

  let hiddenIn: ReportedPhotoTable | null = null;
  if (action === 'hide' && report.target_type === 'photo') {
    hiddenIn = await hideReportedPhoto(admin, report.event_id as string, report.target_id as string);
  }

  if (action === 'hide' && report.target_type === 'chapter') {
    /*
      📰 2026-11-17 (Build 2, Q6 "Report takes one down"): a chapter is now also an ARTICLE at
      /articles/{slug}, readable by anyone. Unfeaturing alone would leave a reported article standing on
      the public feed, so the hide also takes it DOWN (`removed_at`) — it leaves the public read, the
      feed and the article sitemap. Its author still sees it in their own chapters.
    */
    const { error: hideError } = await admin
      .from('creator_chapters')
      .update({
        showcase_featured_at: null,
        showcase_feature_rank: null,
        removed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('public_id', report.target_id as string);
    if (hideError) throw new Error(hideError.message);
    // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
    clearHomeShelf('stories');
    // 🔎 A HIDDEN ARTICLE LEAVES GOOGLE AND AI ANSWERS TOO (owner 17 Nov): hide sets `removed_at`, so the article
    // leaves its page, sitemap-articles.xml, Discover and llms.txt — every read filters `removed_at is null`
    // (lib/articles.server.ts). Refresh the two crawler files now rather than at their hourly revalidate.
    revalidatePath('/sitemap-articles.xml');
    revalidatePath('/llms.txt');
  }

  // 📰 A reply under an article (Build 2): hide = take that reply down. It leaves the public read at once.
  if (action === 'hide' && report.target_type === 'chapter_reply') {
    const { error: hideError } = await admin
      .from('creator_chapter_replies')
      .update({ removed_at: new Date().toISOString() })
      .eq('reply_id', report.target_id as string);
    if (hideError) throw new Error(hideError.message);
    revalidatePath('/articles/[slug]', 'page');
  }

  if (action === 'block') {
    // Resolve the uploading guest. For a photo target, look it up from the
    // capture; for a user target, the target_id is already the guest id.
    let guestId: string | null = null;
    if (report.target_type === 'user') {
      guestId = report.target_id as string;
    } else if (report.target_type === 'photo') {
      const { data: cap } = await admin
        .from('papic_guest_captures')
        .select('guest_id')
        .eq('capture_id', report.target_id as string)
        .maybeSingle();
      guestId = (cap?.guest_id as string | null) ?? null;
    }
    // A8·F-7: "Block uploader" that cannot find the uploader, or whose block is refused, fails — the report stays
    // open and is never stamped "Uploader blocked".
    if (!guestId) throw new Error('Couldn’t find who uploaded this, so nobody was blocked. The report stays open.');
    {
      const { error: blockErr } = await admin.from('event_blocked_users').upsert(
        {
          event_id: report.event_id as string,
          blocked_guest_id: guestId,
          blocked_by_user_id: userId,
          reason: 'Blocked from admin report review.',
        },
        { onConflict: 'event_id,blocked_guest_id', ignoreDuplicates: true },
      );
      if (blockErr) throw new Error(`Couldn’t block the uploader — the report stays open. (${blockErr.message})`);
      // Also hide the offending photo when we block off a photo report.
      if (report.target_type === 'photo') {
        hiddenIn = await hideReportedPhoto(admin, report.event_id as string, report.target_id as string);
      }
    }
  }

  /*
    A hidden photograph is a consent write like any other: the story, the recap,
    both prints and the share card are cached on their own clocks, so without
    this it stayed on all of them after the moderator pressed Hide.
  */
  if (hiddenIn && report.event_id) await everyCopyIsNowStale(report.event_id as string);

  /*
    A SUPPLIER'S PHOTOGRAPH DOES NOT JUST VANISH OUT OF THEIR WORKSPACE.
    `hideReportedPhoto` now reaches the two supplier-owned tables as well
    (owner ruling 2026-09-14: "no. we will honour the guest."), so a tile
    disappears from "What you've shot" or from their portfolio album with no
    error and nothing to read — the same absence-shaped failure the takedown
    lane exists to end, pointed at the other party. Fail-soft: the photograph
    is already down, and a failed notice must not read as a failed takedown.
  */
  /*
    …AND IT COMES OFF THE SUPPLIER'S PUBLIC PAGE TOO (owner 2026-10-28, "OWNER: Agree to all" (1)). An album photo can
    sit on the supplier's page as a COPY ("Put on my page"). Hiding the album row fires the trigger
    `a_hidden_album_photo_leaves_the_page`, which already pulled the copy's ref off the page in the same write; this
    deletes the copied FILE, which SQL cannot. Fail-soft: the photo is off every page before this runs.
  */
  if (hiddenIn === 'vendor_papic_portfolio_photos') {
    await deletePageCopyAfterTakedown(admin, report.target_id as string);
  }

  if (isSupplierOwned(hiddenIn) && report.event_id) {
    await tellTheSupplierItCameDown(
      admin,
      hiddenIn,
      report.target_id as string,
      report.event_id as string,
    );
  }

  // A chapter "hide" takes it down (`removed_at`): off the articles, Discover,
  // the sitemap and search engines — say so honestly in the resolution note. A photo
  // "hide" that found no photograph says THAT, never "Content hidden".
  const actionNote =
    action === 'hide' && report.target_type === 'chapter'
      ? 'Taken down by a Setnayan moderator: off the articles and the Storytellers shelf (the author still sees it).'
      : action === 'hide' && report.target_type === 'chapter_reply'
        ? 'Reply taken down by a Setnayan moderator.'
      : action === 'hide' && report.target_type === 'photo' && !hiddenIn
        ? 'Nothing hidden — the reported photo was not found in this event.'
        : ACTION_NOTE[action];

  const { error: updateError } = await admin
    .from('user_reports')
    .update({
      status: ACTION_STATUS[action],
      action_taken: actionNote,
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('report_id', reportId);
  if (updateError) throw new Error(updateError.message);

  revalidatePath('/admin/user-reports');
}
