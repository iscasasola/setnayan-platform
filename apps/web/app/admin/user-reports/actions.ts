'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { hideReportedPhoto, isSupplierOwned, type ReportedPhotoTable } from '@/lib/hide-a-reported-photo';
import { tellTheSupplierItCameDown } from '@/lib/tell-the-supplier-it-came-down';
import { parseTakedownReason } from '@/lib/article-moderation';
import { tellTheWriter } from '@/lib/tell-the-writer.server';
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
  show: 'Shown after a quick look by a Setnayan moderator.',
};

const ACTION_STATUS: Record<Action, 'open' | 'actioned' | 'dismissed'> = {
  hide: 'actioned',
  block: 'actioned',
  escalate: 'open',
  dismiss: 'dismissed',
  show: 'actioned',
};

/** Who wrote a comment, and the article it sits under (its title and address, for the notice). */
function replyWriter(r: { user_id: unknown; creator_chapters: unknown }) {
  const on = (Array.isArray(r.creator_chapters) ? r.creator_chapters[0] : r.creator_chapters) as { title: string | null; slug: string | null } | null | undefined;
  return { userId: r.user_id as string | null, title: on?.title ?? null, slug: on?.slug ?? null };
}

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

  // 📰 An article or comment comes down with a reason the writer is told (owner 8 Dec 2026, pick 1: "always with a reason").
  const writerReason = parseTakedownReason(formData.get('writer_reason'));

  const admin = createAdminClient();

  // Load the report so we know the target + event.
  const { data: report, error: loadError } = await admin
    .from('user_reports')
    .select('report_id, event_id, target_type, target_id, status')
    .eq('report_id', reportId)
    .maybeSingle();
  if (loadError || !report) {
    throw new Error('Report not found');
  }

  const isArticleReport = report.target_type === 'chapter' || report.target_type === 'chapter_reply';
  if (action === 'hide' && isArticleReport && !writerReason) {
    throw new Error('Pick a reason. The writer is told it.');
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
    // Only a post still up comes down here, so its writer is told once however many reports name it.
    const { data: downed, error: hideError } = await admin
      .from('creator_chapters')
      .update({
        showcase_featured_at: null,
        showcase_feature_rank: null,
        removed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('public_id', report.target_id as string)
      .is('removed_at', null)
      .select('user_id, title, slug, is_journal');
    if (hideError) throw new Error(hideError.message);
    for (const c of downed ?? []) {
      await tellTheWriter(
        { did: 'taken_down', kind: 'article', reason: writerReason! },
        { userId: c.user_id as string | null, title: c.title as string | null, slug: c.slug as string | null, isJournal: Boolean(c.is_journal) },
      );
    }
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
    const { data: downed, error: hideError } = await admin
      .from('creator_chapter_replies')
      .update({ removed_at: new Date().toISOString() })
      .eq('reply_id', report.target_id as string)
      .is('removed_at', null)
      .select('user_id, creator_chapters ( title, slug )');
    if (hideError) throw new Error(hideError.message);
    for (const r of downed ?? []) {
      await tellTheWriter({ did: 'taken_down', kind: 'comment', reason: writerReason! }, replyWriter(r));
    }
  }

  /*
    📰 SHOW IT (Articles Stage 1, 5 Dec 2026): an Anonymous post or reply that names a supplier was HELD by the
    database (`held_at`) and filed here as `names_a_supplier`. "Show it" lifts the hold after the quick look; it stays
    Anonymous. "Hide" takes it down as any reported article or reply. Nothing here feeds the supplier's reviews,
    badges or trust — those read completed bookings only.
  */
  if (action === 'show') {
    if (report.target_type !== 'chapter' && report.target_type !== 'chapter_reply') {
      throw new Error('Only a held article or reply can be shown.');
    }
    // Only what is still held is lifted here, so the writer is told once.
    if (report.target_type === 'chapter') {
      const { data: shown, error: showError } = await admin
        .from('creator_chapters')
        .update({ held_at: null })
        .eq('public_id', report.target_id as string)
        .not('held_at', 'is', null)
        .select('user_id, title, slug, is_journal, removed_at');
      if (showError) throw new Error(`Couldn’t show it — the report stays open. (${showError.message})`);
      for (const c of shown ?? []) {
        if (c.removed_at) continue; // taken down as well: it is not showing, so nobody is told it is
        await tellTheWriter(
          { did: 'shown', kind: 'article' },
          { userId: c.user_id as string | null, title: c.title as string | null, slug: c.slug as string | null, isJournal: Boolean(c.is_journal) },
        );
      }
    } else {
      const { data: shown, error: showError } = await admin
        .from('creator_chapter_replies')
        .update({ held_at: null })
        .eq('reply_id', report.target_id as string)
        .not('held_at', 'is', null)
        .select('user_id, removed_at, creator_chapters ( title, slug )');
      if (showError) throw new Error(`Couldn’t show it — the report stays open. (${showError.message})`);
      for (const r of shown ?? []) {
        if (r.removed_at) continue;
        await tellTheWriter({ did: 'shown', kind: 'comment' }, replyWriter(r));
      }
    }
    revalidatePath('/articles');
    revalidatePath('/sitemap-articles.xml');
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
        : action === 'dismiss' && isArticleReport
          ? 'Left up — no policy violation found.'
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
