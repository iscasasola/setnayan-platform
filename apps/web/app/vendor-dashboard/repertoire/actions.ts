'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { shopRefusal } from '@/lib/shop-refusal';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { findOrCreateSongId, isMusicToolCategory } from '@/lib/songs';
import { parseVideoLink } from '@/lib/video-embed';
import { shopListRefusal } from '@/lib/vendor-role';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopSpecialToolOpen } from '@/lib/paid-widget-open.server';
import { readPaidWidgetStatus } from '@/lib/supplier-store.server';
import type { ToolStatus } from '@/lib/supplier-store';
import { PAID_WIDGET_RESUBSCRIBE_WORDS } from '@/lib/special-tools';

const BASE = '/vendor-dashboard/repertoire';

// Preserve the vendor's current search query across the action redirect so they
// stay on their results after adding / removing.
function back(params: { q?: string; saved?: boolean; error?: string }): never {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.error) sp.set('error', params.error);
  else if (params.saved) sp.set('saved', '1');
  const qs = sp.toString();
  redirect(qs ? `${BASE}?${qs}` : BASE);
}

async function ensureProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  return { supabase, profile, notYours: await shopListRefusal(supabase, user.id, profile.vendor_profile_id, 'songs') };
}

/**
 * 🔒 Song bank is a paid widget (owner a02673ac, 23 Nov): a write goes through only while it is open — bought once in
 * the Toolkit AND on Plus, Pro or Ultra. The page hides the tools when it is shut; a server action is a POST target of
 * its own, so it asks again. null = open; else the sentence to show — an owner off-plan hears "Works again when you
 * subscribe", never "Get it", the same two locks the page draws.
 */
async function songBankRefusal(vendorProfileId: string): Promise<string | null> {
  const admin = createAdminClient();
  const open = await readShopSpecialToolOpen(admin, vendorProfileId, 'song_bank');
  if (open.status === 'unread') return SONG_BANK_UNREAD;
  if (open.status === 'ok' && open.data) return null;
  const widget = await readPaidWidgetStatus(admin, vendorProfileId, 'song_bank').catch((): ToolStatus => ({ kind: 'unread' }));
  if (widget.kind === 'unread') return SONG_BANK_UNREAD;
  if (widget.kind === 'resubscribe') return `Your Song bank is kept. ${PAID_WIDGET_RESUBSCRIBE_WORDS}. Nothing was changed.`;
  return 'Song bank is not open for your shop. Get it once in the Toolkit.';
}

const SONG_BANK_UNREAD = 'We couldn’t check your Song bank just now. Nothing was changed — try again.';

/**
 * Add a song to the vendor's repertoire. Accepts either an existing master
 * `song_id` (a pick from search / curated) or a typed `title` + `artist` (a new
 * song → find-or-create in the master catalogue). The vendor_songs upsert is
 * idempotent (ON CONFLICT DO NOTHING) so re-adding is a no-op, and RLS scopes
 * the write to the vendor's own profile.
 */
export async function addRepertoireSong(formData: FormData) {
  const { supabase, profile, notYours } = await ensureProfile();
  const q = String(formData.get('q') ?? '').trim();
  if (notYours) back({ q, error: notYours });

  // D2 (2026-09-11): this page's OWN access gate already redirects a
  // non-music vendor away before they ever see the form (isMusicVendor,
  // repertoire/page.tsx) — but a server action is a POST target, not a page,
  // and had no check of its own. Defense in depth, not a new restriction:
  // mirrors the same "one music rule" (lib/songs.ts) the More-tools card and
  // the public songs block now share.
  if (!isMusicToolCategory(profile.services)) {
    back({ q, error: 'Song bank is for music performers only.' });
  }
  const shut = await songBankRefusal(profile.vendor_profile_id);
  if (shut) back({ q, error: shut });

  const rawId = String(formData.get('song_id') ?? '').trim();
  let songId: number | null = null;
  if (rawId) {
    const n = Number(rawId);
    if (Number.isInteger(n) && n > 0) songId = n;
  }
  if (!songId) {
    songId = await findOrCreateSongId(
      supabase,
      String(formData.get('title') ?? ''),
      String(formData.get('artist') ?? ''),
    );
  }
  // No song and a typed title = the library could not be read or written, not a missing title.
  if (!songId) back({ q, error: String(formData.get('title') ?? '').trim() ? 'That song didn’t save. Try again.' : 'Add a song title.' });

  const { error } = await supabase
    .from('vendor_songs')
    .upsert(
      { vendor_profile_id: profile.vendor_profile_id, song_id: songId },
      { onConflict: 'vendor_profile_id,song_id', ignoreDuplicates: true },
    );
  if (error) back({ q, error: shopRefusal('addRepertoireSong', error) });

  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath(BASE);
  back({ q, saved: true });
}

export async function removeRepertoireSong(songId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const { supabase, profile, notYours } = await ensureProfile();
  if (notYours) return { ok: false, error: notYours };
  if (!Number.isInteger(songId) || songId <= 0) return { ok: false, error: 'Missing song.' };
  const shut = await songBankRefusal(profile.vendor_profile_id);
  if (shut) return { ok: false, error: shut };

  const { error } = await supabase
    .from('vendor_songs')
    .delete()
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('song_id', songId);
  if (error) return { ok: false, error: shopRefusal('removeRepertoireSong', error) };

  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath(BASE);
  return { ok: true };
}

/**
 * Link (or clear) a video of THIS band performing THIS song.
 *
 * Owner 2026-08-18: *"they can link videos of them performing that song via
 * youtube link."* A band could say "I can play this" and could not show it — a
 * couple choosing between three bands who all claim Forevermore had nothing to
 * compare.
 *
 * ✅ Validated with the app's existing `parseVideoLink`, which already accepts
 * YouTube, Vimeo, Facebook, TikTok and Instagram. RULE 0: not a new URL parser.
 *
 * ⛔ No database CHECK on the URL shape, deliberately — a constraint encoding
 * today's platform list would refuse tomorrow's, loudly, to a band who did
 * nothing wrong. The app is the right place for a rule that changes.
 *
 * 🪤 A ZERO-ROW UPDATE IS A SILENT REFUSAL. Supabase resolves rather than
 * throwing, and an RLS filter and a successful no-op are the same shape. Without
 * the read-back this would report success on somebody else's song and the band
 * would believe the link saved.
 */
export async function setPerformanceLink(formData: FormData) {
  const { supabase, profile, notYours } = await ensureProfile();
  const songId = Number(String(formData.get('song_id') ?? '').trim());
  const raw = String(formData.get('performance_url') ?? '').trim();
  const q = String(formData.get('q') ?? '').trim();

  if (notYours) back({ q, error: notYours });
  if (!Number.isInteger(songId) || songId <= 0) back({ q, error: 'Missing song.' });
  const shut = await songBankRefusal(profile.vendor_profile_id);
  if (shut) back({ q, error: shut });

  // Empty clears the link — removing a video must be as easy as adding one.
  let value: string | null = null;
  if (raw) {
    const parsed = parseVideoLink(raw);
    if (!parsed) {
      back({
        q,
        error:
          'That link was not recognised. Paste the address of a YouTube, Vimeo, ' +
          'Facebook, TikTok or Instagram video.',
      });
    }
    value = raw;
  }

  const { data, error } = await supabase
    .from('vendor_songs')
    .update({ performance_url: value })
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('song_id', songId)
    .select('song_id');

  if (error) back({ q, error: shopRefusal('setPerformanceLink', error) });
  if (!data || data.length === 0) {
    back({ q, error: 'That song is not in your repertoire, so the link was not saved.' });
  }

  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath(BASE);
  back({ q, saved: true });
}
