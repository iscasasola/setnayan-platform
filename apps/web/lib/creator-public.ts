/**
 * Creator "Adventure Chapter" — PUBLIC read path (CP-3 / CP-4).
 *
 * Reads run through the service-role admin client and filter in app code — the
 * SAME pattern app/u/[userSlug]/page.tsx uses for public reads. The
 * `creator_chapters` public-read RLS is defense-in-depth, not the gate we rely
 * on here; callers MUST first confirm the owner's public profile is enabled
 * (users.public_profile_enabled) before surfacing anything. Creator is
 * user-native (2026-07-16): a published chapter on a public profile IS the
 * creator signal — there is no is_creator flag.
 *
 * Red lines honored:
 *   • WHEN THERE IS A VIDEO, embed only — we return the stored NORMALIZED
 *     embed_url (produced by lib/creator-chapters `normalizeEmbed`); rendering
 *     always goes through the sandboxed, allowlisted ChapterEmbedFrame, and
 *     Setnayan never hosts the edit. A chapter may equally have NO video and be
 *     told entirely in `body` (owner 2026-08-12) — that is not a degraded
 *     chapter, it is the normal case.
 *   • timeline, not a feed — chapters come back newest-first, published only.
 *   • owned-music-only — teaser render is a different agent; teaser_r2_key is
 *     surfaced optional/absent here and never fabricated.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { resolveVendorDisplayName } from '@/lib/vendors';
import { isPubliclyVisible, parseVisibility } from '@/lib/vendor-visibility';
import { isTrueNameTier } from '@/lib/vendor-tier-caps';
import {
  chapterHasReadableContent,
  type ChapterKind,
  type EmbedProvider,
} from '@/lib/creator-chapters';

/**
 * The parsed, app-owned shape of `creator_chapters.substrate` (a bag of refs).
 * ⚠ `itinerary` is GONE — it became the first-class `body` column (the story)
 * in migration 20271140092009.
 */
export type ChapterSubstrate = {
  papic_gallery_id?: string;
  vendor_ids?: string[];
};

export type PublicChapter = {
  chapter_id: string;
  public_id: string;
  title: string;
  kind: ChapterKind;
  /** The EDITORIAL — the story itself, and a chapter's primary content. */
  body: string | null;
  embed_url: string | null;
  embed_provider: EmbedProvider | null;
  teaser_r2_key: string | null;
  substrate: ChapterSubstrate;
  /** The celebration this chapter is about — the column that had no writer
   *  until 2026-08-15, and the reason the cross-links could never appear. */
  event_id: string | null;
  /** The day the author says it happened. First key of the chronicle. */
  happened_on: string | null;
  published_at: string | null;
  /** Aggregate public views (no PII) — the audience-layer counter. */
  view_count: number;
};

const CHAPTER_FIELDS =
  'chapter_id, public_id, title, kind, body, embed_url, embed_provider, teaser_r2_key, substrate, event_id, happened_on, published_at, view_count';

function coerceSubstrate(raw: unknown): ChapterSubstrate {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: ChapterSubstrate = {};
  if (typeof r.papic_gallery_id === 'string' && r.papic_gallery_id.trim()) {
    out.papic_gallery_id = r.papic_gallery_id;
  }
  if (Array.isArray(r.vendor_ids)) {
    const ids = r.vendor_ids
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .slice(0, 50);
    if (ids.length > 0) out.vendor_ids = ids;
  }
  return out;
}

function mapRow(row: Record<string, unknown>): PublicChapter {
  return {
    chapter_id: row.chapter_id as string,
    public_id: row.public_id as string,
    title: row.title as string,
    kind: row.kind as ChapterKind,
    body: (row.body as string | null) ?? null,
    embed_url: (row.embed_url as string | null) ?? null,
    embed_provider: (row.embed_provider as EmbedProvider | null) ?? null,
    teaser_r2_key: (row.teaser_r2_key as string | null) ?? null,
    substrate: coerceSubstrate(row.substrate),
    event_id: (row.event_id as string | null) ?? null,
    happened_on: (row.happened_on as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    view_count:
      typeof row.view_count === 'number' ? row.view_count : Number(row.view_count ?? 0),
  };
}

/**
 * A creator's PUBLISHED chapters, newest-first — the profile timeline (CP-3).
 * Only rows that actually carry something to read are returned, so the timeline
 * never renders an empty card.
 *
 * 🔑 THE TEST USED TO BE `!!c.embed_url`, AND THAT WAS A SECOND, SILENT WALL.
 * Behind the publish gate sat three more embed checks — this one, the chapter
 * page's, and the share card's — so even after the publish button was fixed a
 * video-less story would have been dropped from its own author's profile with
 * a success message on screen. Fixing only the visible gate would have shipped
 * a worse bug than the one it closed. See lib/creator-chapters
 * `chapterHasReadableContent`.
 */
export async function fetchPublishedChapters(
  userId: string,
): Promise<PublicChapter[]> {
  return (await fetchPublishedChaptersResult(userId)).items;
}

/**
 * The same read, but it says whether it WORKED.
 *
 * 🔑 WHY THIS EXISTS. A rejected Supabase query resolves `{ data: null, error }`
 * — it does not throw — so the plain version above cannot tell "this person has
 * published nothing" from "the read was refused". Both come back as an empty
 * array, and the profile page then draws a very different page for each without
 * knowing which it is: with zero chapters and exactly one ongoing public event
 * it REDIRECTS, so a failed read could send somebody who pressed a
 * storyteller's name onto a stranger's wedding page instead of that person's
 * own. The failure is silent, the destination is plausible, and nothing
 * anywhere says a read went wrong.
 *
 * ⚠ THE OMISSION WAS INCONSISTENT WITHIN THIS ONE FILE — `fetchPublishedChapterForShare`
 * below has always checked its `error`. Same module, same table, two habits.
 */
export async function fetchPublishedChaptersResult(
  userId: string,
): Promise<{ items: PublicChapter[]; ok: boolean }> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('creator_chapters')
    .select(CHAPTER_FIELDS)
    .eq('user_id', userId)
    .eq('status', 'published')
    // 📰 The Journal is Setnayan's, not its owner's (PR #7919 review): never listed as a person's chapter.
    .eq('is_journal', false)
    // 🕶 An anonymous post (Articles Stage 1) never shows under its writer's name, and a held one nowhere.
    .eq('posted_anonymously', false)
    .is('held_at', null)
    .is('removed_at', null) // 📰 taken down by Setnayan: nowhere, not only on Articles
    .order('published_at', { ascending: false });
  if (error) {
    console.error('[creator-public] published chapters read failed', error);
    return { items: [], ok: false };
  }
  return {
    items: ((data ?? []) as Record<string, unknown>[])
      .map(mapRow)
      .filter(chapterHasReadableContent),
    ok: true,
  };
}

/**
 * A single PUBLISHED chapter of a creator, resolved by its human-facing
 * public_id (S89C-…) — the chapter-detail page. Scoped to the owner so a
 * public_id from another account can't be surfaced under the wrong profile.
 */
export async function fetchPublishedChapterByPublicId(
  userId: string,
  publicId: string,
): Promise<PublicChapter | null> {
  if (!publicId) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from('creator_chapters')
    .select(CHAPTER_FIELDS)
    .eq('user_id', userId)
    .eq('public_id', publicId)
    .eq('status', 'published')
    .eq('is_journal', false) // 📰 a Journal post is an article, never a person's chapter
    .eq('posted_anonymously', false) // 🕶 never under its writer's name (Articles Stage 1)
    .is('held_at', null)
    .is('removed_at', null) // 📰 taken down by Setnayan: nowhere, not only on Articles
    .maybeSingle();
  if (!data) return null;
  const chapter = mapRow(data as Record<string, unknown>);
  return chapterHasReadableContent(chapter) ? chapter : null;
}

/**
 * Resolve a PUBLISHED chapter by its public_id alone, together with its owner —
 * for surfaces addressed by the chapter id without a profile slug (the
 * /api/og/chapter/[publicId] share card). Applies the FULL public gate in one
 * place: chapter published + carries something to READ (a story, or a video —
 * `chapterHasReadableContent`, NOT "carries an embed", which is what this line
 * said until 2026-08-13 while the code 30 lines below already said otherwise),
 * AND the owner's profile is
 * public, non-deleted, and slugged (the same conditions the chapter page's
 * resolve() enforces via resolvePublicProfile). Anything short of that returns
 * null — a chapter title / storyteller name is never surfaced for a page that
 * isn't actually public.
 *
 * ⚠ A FAILED READ AND A GENUINE ABSENCE RETURN THE SAME `null` — and that is
 * the CORRECT render, but it must not be the same in the LOGS. Supabase
 * resolves with `{ data: null, error }`; it does not throw. So a rejected query
 * (RLS denial, a dropped column, a network blip) is indistinguishable at the
 * call site from a storyteller who simply unpublished. Callers are right to
 * show nothing either way — an error banner on a public page would be worse —
 * but without the console.error below a real outage would be a silent absence
 * forever, with green CI. Same disease as the phantom column / phantom enum
 * value / phantom RPC argument: the database DECLINES, and the only symptom is
 * that something isn't there.
 */
export async function fetchPublishedChapterForShare(
  publicId: string,
  /** Told when a read was REFUSED — the `null` then is not "unpublished" (the Journal keeps that render briefly). */
  onRefused?: (error: unknown) => void,
): Promise<{
  chapter: PublicChapter;
  ownerName: string;
  ownerSlug: string;
} | null> {
  if (!publicId) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('creator_chapters')
    .select(`${CHAPTER_FIELDS}, user_id`)
    .eq('public_id', publicId)
    .eq('status', 'published')
    .eq('is_journal', false) // 📰 a Journal post never shares as its owner's chapter
    .eq('posted_anonymously', false) // 🕶 an anonymous post never shares under its writer's name
    .is('held_at', null)
    .is('removed_at', null) // 📰 taken down by Setnayan: nowhere, not only on Articles
    .maybeSingle();
  if (error) {
    console.error('[creator-public] chapter share read failed', publicId, error);
    onRefused?.(error);
  }
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const chapter = mapRow(row);
  if (!chapterHasReadableContent(chapter)) return null;

  const { data: owner, error: ownerError } = await admin
    .from('users')
    .select('slug, display_name, public_profile_enabled, deleted_at')
    .eq('user_id', row.user_id as string)
    .maybeSingle();
  if (ownerError) {
    console.error(
      '[creator-public] chapter owner read failed',
      publicId,
      ownerError,
    );
    onRefused?.(ownerError);
  }
  const u = owner as {
    slug: string | null;
    display_name: string | null;
    public_profile_enabled: boolean | null;
    deleted_at: string | null;
  } | null;
  if (!u || u.public_profile_enabled !== true || u.deleted_at || !u.slug) return null;

  return {
    chapter,
    ownerName: u.display_name?.trim() || 'A Setnayan storyteller',
    ownerSlug: u.slug,
  };
}

/**
 * A substrate vendor surfaced behind a chapter. `linked` is the RELATIONSHIP
 * gate (CP-4 · GAP-3): TRUE only when a real creator↔vendor relationship backs
 * the mention — an accepted vendor_creator_offers collab with this chapter's
 * creator, OR a genuine booking tying the vendor to the chapter's event. Only a
 * `linked` vendor is rendered as a shoppable/bookable card (an off-platform lead
 * into /v/[slug]); an UNLINKED vendor (the creator merely typed the id, no
 * relationship) renders as PLAIN TEXT — no link, no Book CTA — so the page never
 * manufactures a commercial affordance a vendor never agreed to. `slug` is null
 * for an unlinked vendor with no linkable target.
 */
export type ShoppableVendor = {
  slug: string | null;
  name: string;
  city: string | null;
  logoUrl: string | null;
  /** Real-relationship gate — see the type doc. Drives card-vs-text rendering. */
  linked: boolean;
  /**
   * Internal vendor id (PR-C) — used SERVER-SIDE ONLY to join the chapter's
   * accepted collab offers for the viewer-promo line (audience_rate_terms
   * whitelist). Never rendered; the public link target stays /v/[slug].
   */
  vendorProfileId: string;
};

/** Server-side context that establishes whether a substrate vendor is REAL. */
export type ShoppableVendorContext = {
  /** The chapter owner (creator). Matched against vendor_creator_offers.creator_user_id. */
  creatorUserId: string | null | undefined;
  /** The chapter's event (substrate.papic_gallery_id) — the booking anchor. */
  eventId?: string | null;
};

/**
 * Resolve the substrate's `vendor_ids` (creator-typed — either a business_slug
 * or a public_id) into PUBLICLY-VISIBLE vendor entries (CP-4). Hidden / archived
 * vendors are dropped (never leak a suspended profile), and the name respects the
 * hybrid-anonymity mechanic via resolveVendorDisplayName. Order follows the
 * creator's input.
 *
 * GAP-3 (relationship gate): each entry is flagged `linked` ONLY when a real
 * creator↔vendor relationship exists — an ACCEPTED vendor_creator_offers collab
 * between this chapter's creator and the vendor, OR a genuine booking tying the
 * vendor to the chapter's event (event_vendors.linked_vendor_profile_id). The
 * page renders a shoppable/bookable card ONLY for `linked` vendors; unlinked ones
 * render as plain text. A self-asserted vendor_id with no relationship can no
 * longer manufacture a Setnayan-looking "book this vendor" affordance. Read-only
 * surfacing — no inquiry flow here.
 */
export async function resolveShoppableVendors(
  vendorIds: string[] | undefined,
  context: ShoppableVendorContext = { creatorUserId: null },
): Promise<ShoppableVendor[]> {
  const ids = (vendorIds ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 50);
  if (ids.length === 0) return [];

  const admin = createAdminClient();
  const { data } = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, public_id, business_name, business_slug, logo_url, location_city, public_visibility, name_revealed_at, tier_state, services, screen_name, verification_state',
    )
    .or(`business_slug.in.(${ids.join(',')}),public_id.in.(${ids.join(',')})`);

  const rows = (data ?? []) as Array<{
    vendor_profile_id: string;
    public_id: string | null;
    business_name: string | null;
    business_slug: string | null;
    logo_url: string | null;
    location_city: string | null;
    public_visibility: string | null;
    name_revealed_at: string | null;
    tier_state: string | null;
    services: string[] | null;
    screen_name: string | null;
    verification_state: string | null;
  }>;

  // Index by both keys so we can preserve the creator's input order. A vendor with
  // no business_slug is still INCLUDED (it can render as plain text) — the slug is
  // only required to LINK, not to name.
  const byKey = new Map<string, (typeof rows)[number]>();
  const visibleProfileIds: string[] = [];
  for (const r of rows) {
    if (!isPubliclyVisible(parseVisibility(r.public_visibility))) continue;
    if (r.business_slug) byKey.set(r.business_slug, r);
    if (r.public_id) byKey.set(r.public_id, r);
    visibleProfileIds.push(r.vendor_profile_id);
  }

  // RELATIONSHIP gate — which of these vendors actually has a real tie to this
  // creator / this chapter's event. Fail-closed: any read error → the set stays
  // empty → those vendors downgrade to plain text (never a fake shoppable card).
  const linkedProfileIds = await resolveLinkedVendorProfileIds(
    admin,
    visibleProfileIds,
    context,
  );

  const out: ShoppableVendor[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const r = byKey.get(id);
    if (!r || seen.has(r.vendor_profile_id)) continue;
    seen.add(r.vendor_profile_id);
    const linked = Boolean(r.business_slug) && linkedProfileIds.has(r.vendor_profile_id);
    out.push({
      // Only a linked vendor exposes its /v/[slug] link target.
      slug: linked ? r.business_slug : null,
      name: resolveVendorDisplayName({
        business_name: r.business_name,
        name_revealed_at: r.name_revealed_at ?? null,
        primary_canonical_service: r.services?.[0] ?? null,
        location_city: r.location_city,
        services: r.services ?? null,
        screen_name: r.screen_name ?? null,
        isPaidTier: isTrueNameTier(r.tier_state ?? null),
        is_verified: r.verification_state === 'verified',
      }),
      city: r.location_city,
      logoUrl: r.logo_url,
      linked,
      vendorProfileId: r.vendor_profile_id,
    });
  }
  return out;
}

/**
 * The subset of `profileIds` that carry a REAL relationship for GAP-3's card
 * gate: an ACCEPTED vendor_creator_offers collab with `creatorUserId`, OR a
 * booking on `eventId` (event_vendors.linked_vendor_profile_id). Best-effort —
 * each read is independently wrapped; an error contributes nothing (fail-closed).
 */
async function resolveLinkedVendorProfileIds(
  admin: ReturnType<typeof createAdminClient>,
  profileIds: string[],
  context: ShoppableVendorContext,
): Promise<Set<string>> {
  const linked = new Set<string>();
  const ids = [...new Set(profileIds.filter(Boolean))];
  if (ids.length === 0) return linked;

  // 1. Accepted creator↔vendor collab (the offer row IS the relationship).
  const creatorUserId = context.creatorUserId?.trim?.() || context.creatorUserId || null;
  if (creatorUserId) {
    try {
      const { data } = await admin
        .from('vendor_creator_offers')
        .select('vendor_id')
        .eq('creator_user_id', creatorUserId)
        .eq('status', 'accepted')
        .in('vendor_id', ids);
      for (const row of (data ?? []) as Array<{ vendor_id: string }>) {
        if (row.vendor_id) linked.add(row.vendor_id);
      }
    } catch {
      /* fail-closed — no collab evidence */
    }
  }

  // 2. Genuine booking tying the vendor to the chapter's event.
  // ⚠ THIS ONLY FILTERS — it decides whether a vendor the AUTHOR NAMED is
  // linked. It never SOURCES the list. Sourcing is `loadBookedVendorProfileIds`
  // below, and the difference is why "Shop this event" stayed empty even on a
  // chapter attached to a day whose suppliers the product already knew.
  const eventId = context.eventId?.trim() || null;
  if (eventId) {
    try {
      const { data } = await admin
        .from('event_vendors')
        .select('linked_vendor_profile_id')
        .eq('event_id', eventId)
        .in('linked_vendor_profile_id', ids);
      for (const row of (data ?? []) as Array<{ linked_vendor_profile_id: string | null }>) {
        if (row.linked_vendor_profile_id) linked.add(row.linked_vendor_profile_id);
      }
    } catch {
      /* fail-closed — no booking evidence */
    }
  }

  return linked;
}

/**
 * The suppliers who actually worked a celebration — the source for "Shop this
 * event" when the author has not narrowed the list themselves.
 *
 * 🔴 WHY THIS EXISTS. The product already knew, in `event_vendors`, exactly who
 * was booked on the day — and used that knowledge ONLY to filter a list the
 * author had to type by hand. So a chapter attached to a real celebration still
 * showed no suppliers unless somebody pasted their ids, and nobody ever did:
 * production's one published chapter carries none.
 * 🔑 THE SAME FACT, ALREADY STORED, WAS BEING CHECKED AGAINST BUT NEVER READ
 * FROM. Knowing something and offering it are different things.
 *
 * ⚠ Only ever the day's OWN suppliers. This sources candidates; every one of
 * them still goes through `resolveShoppableVendors`, which re-derives the tie
 * and renders an unlinked name as plain text. It can therefore widen who is
 * CREDITED, never who is presented as bookable on a claim that isn't real.
 *
 * Best-effort: any failure returns [] so the chapter renders without the
 * shelf rather than not at all.
 */
export async function loadBookedVendorProfileIds(eventId: string): Promise<string[]> {
  const id = eventId.trim();
  if (!id) return [];
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from('event_vendors')
      .select('linked_vendor_profile_id')
      .eq('event_id', id)
      .not('linked_vendor_profile_id', 'is', null);
    if (error) console.error('[supabase-error] lib/creator-public.ts · from:event_vendors.select', error);
    // 🪤 A REJECTED QUERY IS NOT A THROWN ERROR — Supabase resolves with
    // { error }, so an unchecked read would make a lost grant look like
    // "this day had no suppliers", which is indistinguishable from the truth.
    if (error || !data) return [];
    const ids = new Set<string>();
    for (const row of data as Array<{ linked_vendor_profile_id: string | null }>) {
      if (row.linked_vendor_profile_id) ids.add(row.linked_vendor_profile_id);
    }
    return [...ids];
  } catch {
    return [];
  }
}

/**
 * The DAY each attached celebration happened, for the chapters on a public
 * timeline.
 *
 * 🔑 WHY A SECOND READ RATHER THAN A COLUMN. A chapter's place in the chronicle
 * is the celebration's date, and that date lives on the celebration — a copy
 * stamped onto the chapter at write time would keep the old day the moment a
 * host moved theirs, and the wrong number would then be printed on a public
 * page with nothing to blame.
 *
 * ⚠ A REFUSED READ RETURNS AN EMPTY MAP, and the caller falls back to the
 * publish date — the numbering the page had before this existed. Degrading to
 * the old order is honest; refusing to render somebody's timeline because a
 * date lookup failed is not.
 */
export async function loadChapterEventDays(
  eventIds: ReadonlyArray<string | null>,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = Array.from(new Set(eventIds.filter((id): id is string => !!id)));
  if (ids.length === 0) return out;
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return out;
  }
  const { data, error } = await admin
    .from('events')
    .select('event_id, event_date')
    .in('event_id', ids);
  if (error) {
    console.error('[creator-public] chapter event days read failed', error);
    return out;
  }
  for (const row of (data ?? []) as Array<{
    event_id: string;
    event_date: string | null;
  }>) {
    // A plain day string, never a Date — a 12 Dec celebration must not read as
    // 11 Dec for a reader west of Greenwich.
    if (row.event_date) out.set(row.event_id, row.event_date.slice(0, 10));
  }
  return out;
}
