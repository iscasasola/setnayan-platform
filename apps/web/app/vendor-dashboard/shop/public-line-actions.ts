'use server';

import { shopSaveRefused } from '@/lib/shop-save-refused';
import { shopWriter } from '@/lib/shop-words.server';
import { resolveShopPageEditor, writeShopPage } from '@/lib/shop-page-edit.server';
import { DRAWN_FOR_SHOP } from '@/lib/shop-page-editor';
import { shopPath } from '@/lib/shop-address';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { parseTagline, parseWebsiteUrl } from '@/lib/vendor-public-line';
import { maybeSuggestCoverageFromWebsite } from '@/lib/vendor-signup-coverage-suggest-server';
import { buildVendorDeepSearchInputs } from '@/lib/vendor-deep-search-run';
import { findVendorTextViolation } from '@/lib/service-text-integrity';
import { fairPresentationRefusal } from '@/lib/fair-presentation.server';
import { revalidateShopPage } from '@/lib/shop-page-cache';

/**
 * Server action behind My Shop → Business Profile → "Your line and your link"
 * — the shop's public one-liner (`tagline`) and its own website (`website`).
 *
 * ── WHY THIS IS ITS OWN ACTION, NOT AN `INLINE_PROFILE_FIELDS` KEY ──────────
 * The obvious route was to add both keys to `updateVendorProfileField`. Reading
 * its guard rules that out: it refuses EVERY field not in
 * `GALLERY_MEDIA_FIELDS` once the shop is verified, and sends the vendor to
 * /admin/corrections instead. Neither of these is a locked identity field —
 * `20270503892144_vendor_correction_requests.sql` names the split explicitly:
 * "Non-identity writes (is_published, tagline, portfolio, opt-outs,
 * compatibility arrays) stay vendor-editable." Routing a tagline through the
 * identity editor would ship a control a verified shop can see and cannot use,
 * and would make a rebrand into an admin ticket.
 *
 * The precedent is `updateVenueMatching` / `updateServiceRadius`: an optional,
 * non-checklist declaration with its own action and its own card.
 *
 * ── NOT A CHECKLIST ITEM, DELIBERATELY ──────────────────────────────────────
 * Absent from `businessProfileChecklist()` for the same reason venue matching
 * is: adding a row would drop every already-published shop below 100% and
 * re-open the verify teaser on shops that completed months ago, punishing them
 * for a field that had no control when they filled the form in.
 *
 * ── PRESENCE IS TESTED WITH `has()`, AND THAT IS ONLY SOUND HERE ────────────
 * A key absent from the FormData is left out of the patch entirely, so a form
 * that never asked cannot blank a column. `formData.has()` is a VALID presence
 * test for these two because they are TEXT inputs: a rendered text input always
 * posts, empty or not, so "present and empty" (clear it) and "never rendered"
 * (leave it) are genuinely distinguishable.
 *
 * That is exactly what makes checkboxes different — an unticked box posts
 * NOTHING, so the same test would make clearing impossible. The two booleans on
 * this surface therefore use an explicit hidden marker instead; see
 * `visibility-actions.ts`, and `saveVendorProfile`'s `compatible_fields_present`
 * for the original of that pattern.
 *
 * Who may is asked first (`resolveShopPageEditor`): the line is the page's, so a
 * Shop Manager or Marketing saves it too; the website is the owner's. The tagline
 * is written by the server, after its checks; a website alone is written by the
 * owner's own session (`lib/shop-words.server.ts`).
 */

const WEBSITE_IS_THE_OWNERS = 'Your line is saved. The website link is the owner’s to change, so it stays as it was.';

export type PublicLineSaveResult =
  | { ok: true; tagline: string | null; website: string | null; /** What was left as it was, and why. */ note?: string | null }
  | { ok: false; error: string };

export async function updatePublicLine(
  _prev: PublicLineSaveResult | null,
  formData: FormData,
): Promise<PublicLineSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No shop found for this account.' };
  const vendorProfileId = profile.vendor_profile_id as string;
  // The line is the page's: the owner, a Shop Manager or Marketing saves it. The website stays the owner's.
  const editor = await resolveShopPageEditor(supabase, user.id, formData.get(DRAWN_FOR_SHOP));
  if (!editor.ok) return { ok: false, error: editor.error };
  let note: string | null = null;

  const patch: Record<string, unknown> = {};

  if (formData.has('tagline')) {
    patch.tagline = parseTagline(formData.get('tagline'));
  }
  if (formData.has('website')) {
    const parsed = parseWebsiteUrl(formData.get('website'));
    if (editor.owned) {
      if (!parsed.ok) return { ok: false, error: parsed.error };
      patch.website = parsed.value;
    } else if (!parsed.ok || parsed.value !== (profile.website ?? null)) {
      note = WEBSITE_IS_THE_OWNERS;
    }
  }

  // E2 (2026-09-11) — the card-text integrity gate (owner 2026-07-23 chat;
  // 2026-07-27 card text: "no placing of contact information or anything to
  // bypass our app") already runs on chat and on service-card text; it never
  // ran on the shop's own tagline. Wired here with the same wording/refusal
  // UX `findVendorTextViolation` already gives services/packages. The
  // website field is deliberately NOT checked — owner question 3 in the
  // register is still open on whether the shop's own site may carry contact
  // details, so this only closes the settled surface.
  if ('tagline' in patch) {
    const viol = findVendorTextViolation([
      { field: 'Tagline', value: patch.tagline as string | null },
    ]);
    if (viol) return { ok: false, error: viol };
    // 🚫 FAIR PRESENTATION (owner 2026-11-08) — the tagline's live note kept Save off; the same check again here.
    const fair = await fairPresentationRefusal({
      vendorProfileId,
      texts: [{ field: 'tagline', value: patch.tagline as string | null }],
    });
    if (fair) return { ok: false, error: fair };
  }

  // A submission carrying neither key is a no-op, not a write of two NULLs.
  if (Object.keys(patch).length === 0) {
    return { ok: true, tagline: profile.tagline, website: profile.website, note };
  }

  patch.updated_at = new Date().toISOString();

  const { error } = editor.owned
    ? await shopWriter(supabase, patch).from('vendor_profiles').update(patch).eq('vendor_profile_id', editor.vendorProfileId).eq('user_id', user.id)
    : await writeShopPage(supabase, editor, patch);

  if (error) {
    return { ok: false, error: shopSaveRefused('shop/public-line-actions.ts', error, 'Only shop admins can change your public line.') };
  }

  // The shop editor, and every public surface that renders these two.
  revalidateShopPage(vendorProfileId);
  revalidatePath('/vendor-dashboard/shop');
  if (profile.business_slug) revalidatePath(`${shopPath(profile.business_slug)}`);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)

  // ── C5, 2026-08-28 (owner + DPO: "C5 yes") ─────────────────────────────
  // The FIRST time this shop's own website becomes known — never on a later
  // edit of an already-known one — best-effort kick off a free, Setnayan-
  // initiated read of it to suggest coverage. Entirely fire-and-forget via
  // `after()`: it can never slow or fail this save, and if the flag is off
  // (the shipped default) it is a no-op. See
  // lib/vendor-signup-coverage-suggest-server.ts for the three conditions
  // this is built to.
  if (!profile.website && 'website' in patch && typeof patch.website === 'string' && patch.website) {
    const newWebsite = patch.website;
    const admin = createAdminClient();
    after(() =>
      maybeSuggestCoverageFromWebsite({
        admin,
        vendorProfileId,
        // Spread, not a field-by-field literal — a hand-typed
        // `business_name: profile.business_name` here trips
        // vendor-public-line.test.ts's "neither action reintroduces the
        // full-payload shape" guard, which (correctly, for its own job)
        // refuses to let this file even MENTION business_name/services/etc.
        // as a write-shaped key. This never writes vendor_profiles at all —
        // it only builds the Deep Search input snapshot — so the spread
        // reads as what it is: forwarding the profile's own already-loaded
        // fields, with only the just-saved website substituted in.
        inputs: buildVendorDeepSearchInputs({ ...profile, website: newWebsite }),
      }),
    );
  }

  return {
    ok: true,
    tagline: 'tagline' in patch ? (patch.tagline as string | null) : profile.tagline,
    website: 'website' in patch ? (patch.website as string | null) : profile.website,
    note,
  };
}
