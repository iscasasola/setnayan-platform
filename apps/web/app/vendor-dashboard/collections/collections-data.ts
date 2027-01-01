import 'server-only';
import { readListedPlaces } from '@/lib/shop-places.server';
import { shopPlaceNames } from '@/lib/shop-places';

import type { SupabaseClient } from '@supabase/supabase-js';
import { onlyMyCrewDays } from '@/lib/crew-days.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchDueFeeBills, FEE_BILLS_UNREADABLE } from '@/lib/booking-fee-disclosure.server';
import { overdueTopUps } from '@/lib/booking-fee-top-up';
import { feePayHref } from '@/lib/vendor-booking-fees';
import { manilaToday } from '@/lib/std-views';
import type { VendorProfileRow } from '@/lib/vendor-profile';
import { MICROSITE_COLUMNS, micrositeFromRow } from '@/lib/vendor-microsite';
import { pageSavedFrom, type PageSaved } from '@/lib/supplier-page-draft';
import { COLLECTION_SECTION_NAME, type CollectionsInput } from '@/lib/supplier-collections';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { isInstagramConnectConfigured } from '@/lib/vendor-instagram';
import {
  fetchVendorIgConnection,
  fetchVendorIgMediaForOwner,
  type VendorIgConnectionStatus,
  type VendorIgMediaRow,
} from '@/lib/vendor-instagram-status';
import { moodboardLibraryAccessForProfile } from '@/lib/moodboard-library-access';
import { getInspirationParts } from '@/lib/inspiration-parts-db';
import { r2SignedGet, R2_BUCKETS } from '@/lib/r2';
import { parseR2Ref } from '@/lib/nsfw-screen';
import { visiblePortfolioPhotos } from '@/lib/vendor-papic-portfolio-album';
import { fetchVendorPoolBookings, type PoolBookingEntry } from '@/lib/vendor-schedule';
import { loadVendorFeaturedStories } from '@/lib/realstories-vendor';
import { fetchShopInspirationLooks, type ShopInspirationClient } from '@/lib/shop-inspiration.server';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { videoTitlesOf } from '@/lib/video-link-titles';
import { readPortfolioPhotoViews } from '@/lib/supplier-hero.server';
import { bestWorkOf, type BestWorkPhoto } from '@/lib/portfolio-best-work';
import {
  ALBUM_OPEN_MAX,
  eventAlbums,
  inspirationAlbums,
  serviceAlbums,
  type EventFacts,
  type PortfolioGroups,
} from '@/lib/portfolio-groups';
import { readTagEventLinesOrUnread } from '@/lib/inspiration-tags.server';
import type { AlbumStats } from '@/lib/portfolio-albums';
import { cardPhotoKeys, portfolioPhotoKeys } from '@/lib/portfolio-count-label';
import { moveTargets, type PortfolioSelectFacts } from '@/lib/portfolio-select';

/**
 * YOUR COLLECTIONS — one count per store, read where each already lives (simpler supplier dashboard step 5;
 * `lib/supplier-collections.ts` names every store and why it is or is not switchable).
 *
 * 🔑 COUNTS, NOT ROWS. Every store is asked for the least that answers "how many, and from how many events": a head
 * count where the number is the answer, the one id column where "from N events" is. Nothing is presigned but the page
 * gallery (its uploader draws thumbnails) — opening a collection is that collection's own screen.
 *
 * 🔑 EACH READ FAILS ON ITS OWN, INTO "NOT READ". A refused count is `null` in `CollectionsInput`, which the row
 * prints as "Could not be read just now" — never "Nothing yet", which would be a claim about the supplier.
 *
 * The page's published curation is read in the same select as the plan, so the "show on my page" switch is compared
 * against the page AS PUBLISHED — the same `PageSaved` Your page prunes its draft against (`pageSavedFrom`).
 */
export type CollectionsData = {
  vendorId: string;
  input: CollectionsInput;
  saved: PageSaved;
  portfolioRefs: string[];
  portfolioDisplayMap: Record<string, string>;
  galleryVideoLinks: string[];
  /** 🎬 Each video link's title, keyed by the link (`lib/video-link-titles.ts`). null = the row was unread — the editor
   *  then offers no Title field, so a save can never wipe titles it could not see. */
  videoTitles: Record<string, string> | null;
  igConfigured: boolean;
  igConnection: VendorIgConnectionStatus | null;
  igMedia: VendorIgMediaRow[];
  igUnavailable: boolean;
  /**
   * 🖼 THE ALBUMS OPEN IN PLACE (owner 8 Nov, spec §10 #24: "each album can expand"): up to 9 display URLs per
   * collection that can show its photos here (the page gallery, the service cards, Instagram), plus how many it holds
   * — the grid's last tile says "+N". A collection not listed opens its own screen (albums by event, own shots,
   * delivered, the mood board). A URL that could not be presigned is left out, never drawn broken.
   */
  previews: Partial<Record<'page' | 'cards' | 'instagram', { urls: string[]; total: number }>>;
  /**
   * 🖼 THE THREE GROUPS + the stories (Build 2 §10 #35 + the parity item "stories couples published"): every album a
   * store that already exists (`lib/portfolio-groups.ts`). Each album opens into the body (§10 #40).
   */
  groups: PortfolioGroups;
  /** 🌱 The shop's trades supply an inspiration part — Portfolio draws "Add to the inspiration library" (moved from Shop). */
  libraryOpen: boolean;
  /**
   * ⭐ YOUR BEST WORK (ruling 5940): the page photos couples opened most, most-viewed first, from the counter that
   * already exists (`vendor_portfolio_photo_views`). `null` = the count could not be read — said, never "Nothing yet".
   */
  best: BestWorkPhoto[] | null;
  /**
   * ✋ LONG-PRESS SELECT (owner 3 Dec 2026): each drawn photo's stored ref by its display URL, the photos filed into a
   * client's event files (they stay), and the groups a photo moves to (`lib/portfolio-select.ts`).
   */
  select: PortfolioSelectFacts;
  /** 🖼 The supplier's stored section order (`portfolio_section_order`); `null` = unread → the shipped order. */
  sectionOrder: string[] | null;
  /**
   * 🖼 ROW 1's numbers (Portfolio, simpler — owner 2026-11-19): couples' opens per service card and the page gallery's
   * photo views summed — the two counters the app ALREADY has, never a third — and when the shop last opened each album
   * (`vendor_album_opens`). Each part is `null` when its read was refused: said, never drawn as 0.
   */
  albumStats: AlbumStats;
  /**
   * 📍 SEARCH BY PLACE COULD NOT BE FED: the events' venues and booked cards (or the looks' tagged events) were refused.
   * The albums still draw, found by name — and the screen SAYS the search is by name only, instead of a place search
   * that silently misses its matches.
   */
  placesUnread: boolean;
};

/** How many photos an opened album shows before its "+N" tile (spec §10 #24: "first 9"). */
export const ALBUM_PREVIEW = 9;

/** The Instagram media read is capped (`fetchVendorIgMediaForOwner`); at the cap the count says "N+". */
const IG_LIMIT = 30;

export async function loadCollectionsData(
  supabase: SupabaseClient,
  profile: VendorProfileRow,
  userId: string,
): Promise<CollectionsData> {
  const vendorId = profile.vendor_profile_id;
  // 🔢 The page gallery by the one portfolio rule (`portfolioPhotoKeys`) — the count Today shows is this list's length.
  const portfolioRefs = portfolioPhotoKeys(profile.portfolio_r2_keys as string[] | null);
  const galleryVideoLinks = (profile.gallery_video_links ?? []) as string[];

  const ownRead = (async () => {
    const { data, error } = await supabase
      .from('vendor_profiles')
      // `gallery_video_titles` rides this one row read (Video links' titles, migration 20271334860034) — no new request.
      // …and `portfolio_section_order` (Reorder, migration 20271347719658) — same row, no new request.
      .select(`tier_state, gallery_video_titles, portfolio_section_order, ${MICROSITE_COLUMNS}`)
      .eq('vendor_profile_id', vendorId)
      .maybeSingle();
    if (error) logQueryError('VendorCollections.ownRow', error, { vendorId }, 'graceful_degrade');
    return (data as Record<string, unknown> | null) ?? null;
  })().catch((err) => {
    logQueryError('VendorCollections.ownRow', err, { vendorId });
    return null;
  });

  const cardsRead = (async () => {
    const { data, error } = await supabase
      .from('vendor_services')
      .select('vendor_service_id, title, primary_photo_r2_key, showcase_photo_r2_keys, showcase_video_r2_key')
      .eq('vendor_profile_id', vendorId)
      .order('created_at', { ascending: false });
    if (error) {
      logQueryError('VendorCollections.cards', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const rows = (data ?? []) as {
      vendor_service_id: string;
      title: string | null;
      primary_photo_r2_key: string | null;
      showcase_photo_r2_keys: string[] | null;
      showcase_video_r2_key: string | null;
    }[];
    // 🔢 One photo rule (`cardPhotoKeys`, item 8): a photo on two cards is one photo, never two slots.
    const keys = cardPhotoKeys(rows);
    return {
      cards: rows.length,
      photos: keys.length,
      videos: rows.filter((r) => r.showcase_video_r2_key).length,
      previewKeys: keys.slice(0, ALBUM_PREVIEW),
      // 🖼 Your services (§10 #35): one album per card, its own photos.
      perCard: rows.map((r) => {
        const own = cardPhotoKeys([r]);
        return { id: r.vendor_service_id, title: r.title, keys: own.slice(0, ALBUM_OPEN_MAX), total: own.length };
      }),
    };
  })().catch((err) => {
    logQueryError('VendorCollections.cards', err, { vendorId });
    return null;
  });

  // The private album — its own RLS lets the supplier read it; taken-down photos are not theirs to count.
  const albumsRead = (async () => {
    const { data, error } = await supabase
      .from('vendor_papic_portfolio_photos')
      .select('photo_id, event_id, r2_object_key, credits_spent, created_at, hidden_at, nsfw_checked')
      .eq('vendor_profile_id', vendorId)
      .is('hidden_at', null)
      .order('created_at', { ascending: false });
    if (error) {
      logQueryError('VendorCollections.albums', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const rows = (data ?? []) as Array<Parameters<typeof visiblePortfolioPhotos>[0][number]>;
    // 🖼 All your events (§10 #35): the screened photos only — an unscreened or taken-down one is never drawn.
    return { photos: rows.length, events: new Set(rows.map((r) => r.event_id)).size, shown: visiblePortfolioPhotos(rows) };
  })().catch((err) => {
    logQueryError('VendorCollections.albums', err, { vendorId });
    return null;
  });

  // Their own shots — the rules of `lib/vendor-own-captures.ts`: screened, and not taken down by the couple.
  const ownRead2 = (async () => {
    const { count, error } = await supabase
      .from('vendor_papic_captures')
      .select('capture_id', { count: 'exact', head: true })
      .eq('vendor_profile_id', vendorId)
      .eq('nsfw_checked', true)
      .is('hidden_at', null);
    if (error || count === null) {
      if (error) logQueryError('VendorCollections.ownCaptures', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    return { items: count };
  })().catch((err) => {
    logQueryError('VendorCollections.ownCaptures', err, { vendorId });
    return null;
  });

  const deliveredRead = (async () => {
    const { data, error } = await supabase
      .from('booking_handovers')
      .select('event_id')
      .eq('vendor_profile_id', vendorId);
    if (error) {
      logQueryError('VendorCollections.handovers', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const rows = (data ?? []) as { event_id: string }[];
    return { couples: new Set(rows.map((r) => r.event_id)).size, items: rows.length };
  })().catch((err) => {
    logQueryError('VendorCollections.handovers', err, { vendorId });
    return null;
  });

  const igConfigured = isInstagramConnectConfigured();
  const igRead = (async () => {
    if (!igConfigured) return { connection: null, media: [] as VendorIgMediaRow[], unavailable: false };
    try {
      const connection = await fetchVendorIgConnection(vendorId);
      const media = connection ? await fetchVendorIgMediaForOwner(vendorId, IG_LIMIT) : [];
      return { connection, media, unavailable: false };
    } catch (err) {
      logQueryError('VendorCollections.instagram', err, { vendorId });
      return { connection: null, media: [] as VendorIgMediaRow[], unavailable: true };
    }
  })();

  const parts = await getInspirationParts();
  const access = moodboardLibraryAccessForProfile(profile, parts);
  const moodRead = (async () => {
    if (!access.allowed) return { allowed: false, looks: 0, declined: 0 };
    const { data, error } = await createAdminClient()
      .from('moodboard_library_assets')
      .select('approved_at, rejected_at, retired_at')
      .eq('uploaded_by', userId);
    if (error) {
      logQueryError('VendorCollections.moodboard', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const rows = (data ?? []) as { approved_at: string | null; rejected_at: string | null; retired_at: string | null }[];
    const live = rows.filter((r) => !r.retired_at);
    return { allowed: true, looks: live.length, declined: live.filter((r) => r.rejected_at).length };
  })().catch((err) => {
    logQueryError('VendorCollections.moodboard', err, { vendorId });
    return null;
  });

  // 🗓 The shop's bookings — ONE read for two answers: the event albums' titles and the stories' events (the same pool
  // read Share your work uses, for the same reason: a story is only ever one of this shop's own booked events).
  const poolRead: Promise<PoolBookingEntry[] | null> = fetchVendorPoolBookings(supabase, vendorId).catch((err) => {
    logQueryError('VendorCollections.bookings', err, { vendorId }, 'graceful_degrade');
    return null;
  });
  // 📣 Stories couples published with this shop credited (the parity item) — chained on the pool read.
  const storiesRead = poolRead.then(async (pool) => {
    if (pool === null) return null;
    try {
      return await loadVendorFeaturedStories(pool.map((b) => b.eventId));
    } catch (err) {
      logQueryError('VendorCollections.stories', err, { vendorId }, 'graceful_degrade');
      return null;
    }
  });
  // 🌱 Inspiration you curated — the approved looks its page shows, only for a shop that supplies looks.
  const looksRead = access.allowed
    ? fetchShopInspirationLooks(createAdminClient() as unknown as ShopInspirationClient, vendorId, parts).catch((err) => {
          logQueryError('VendorCollections.looks', err, { vendorId }, 'graceful_degrade');
          return null;
        })
    : Promise.resolve('off' as const);
  // The flag only decides whether an album links to its own page; unread → no link (the album still shows), logged.
  const papicRead = isVendorPapicCaptureEnabled().catch((err) => {
    logQueryError('VendorCollections.papicFlag', err, { vendorId }, 'graceful_degrade');
    return false;
  });
  // The event albums' photos, signed on the media bucket (the album page's own signer) — every one since 3 Dec 2026
  // (`ALBUM_OPEN_MAX` no longer caps): the opened album draws them all on the Memories grid, loading as they scroll in.
  const albumUrlsRead = albumsRead.then(async (a) => {
    if (!a) return null;
    const perEvent = new Map<string, number>();
    const signed = await Promise.all(
      a.shown.map(async (p) => {
        const n = perEvent.get(p.eventId) ?? 0;
        perEvent.set(p.eventId, n + 1);
        if (n >= ALBUM_OPEN_MAX) return { eventId: p.eventId, url: null, createdAt: p.importedAt ?? '', ref: p.r2Key };
        const { key } = parseR2Ref(p.r2Key);
        // An unsigned photo still counts toward the album; an album with none to show says so (`AlbumGrid`).
        const url = await r2SignedGet({ bucket: R2_BUCKETS.media, key, expiresIn: 3600 }).catch((err) => {
          logQueryError('VendorCollections.albumSign', err, { vendorId, eventId: p.eventId }, 'graceful_degrade');
          return null;
        });
        // ✋ The stored ref beside the URL: an album photo can be picked for Delete (owner 3 Dec 2026, "Delete for good").
        return { eventId: p.eventId, url, createdAt: p.importedAt ?? '', ref: p.r2Key };
      }),
    );
    return signed;
  });
  // Each card's own photos, signed the way the page gallery is — each URL kept beside its stored ref, so a picked
  // photo names the ref the server re-checks (long-press select).
  const cardAlbumsRead = cardsRead.then(async (c) => {
    if (!c) return null;
    return Promise.all(
      c.perCard.map(async (card) => {
        const pairs = (
          await Promise.all(
            card.keys.map(async (key) => {
              const url = await displayUrlForStoredAsset(key).catch((err) => {
                logQueryError('VendorCollections.cardAlbum', err, { vendorId, key });
                return null;
              });
              return url ? ([key, url] as const) : null;
            }),
          )
        ).filter((x): x is readonly [string, string] => x !== null);
        return { id: card.id, title: card.title, total: card.total, urls: pairs.map(([, u]) => u), pairs };
      }),
    );
  });
  // ✋ THE PHOTOS FILED INTO A CLIENT'S EVENT FILES (owner 3 Dec 2026, Portfolio select: such a photo stays) — the
  // shop's own mapping rows (`event_supplier_files`, grp 'linked', `portfolio_ref` = the photo's stored ref), named by their event (`events.display_name`, the same service-role read the bookings' names use). Refused
  // → null: the bar then counts no photo as filed, and the server — which checks again — says what stayed.
  const filedRead: Promise<Record<string, { eventId: string; name: string }> | null> = (async () => {
    const mine = (db: SupabaseClient) => db.from('event_supplier_files').select('portfolio_ref, event_id').eq('vendor_profile_id', vendorId).eq('grp', 'linked');
    // Which photos are filed is the same for everybody on this page; the event's name only for who reads its files.
    const [{ data, error }, named] = await Promise.all([mine(createAdminClient()), mine(supabase)]);
    if (error) {
      logQueryError('VendorCollections.filed', error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const rows = ((data ?? []) as { portfolio_ref: string | null; event_id: string }[]).filter((r): r is { portfolio_ref: string; event_id: string } => Boolean(r.portfolio_ref));
    if (rows.length === 0) return {};
    const ids = await onlyMyCrewDays(supabase, vendorId, ((named.data ?? []) as { event_id: string }[]).map((r) => r.event_id));
    const ev = await createAdminClient().from('events').select('event_id, display_name').in('event_id', ids);
    if (ev.error) {
      logQueryError('VendorCollections.filedNames', ev.error, { vendorId }, 'graceful_degrade');
      return null;
    }
    const nameOf = new Map(((ev.data ?? []) as { event_id: string; display_name: string | null }[]).map((e) => [e.event_id, (e.display_name ?? '').trim()] as const));
    const out: Record<string, { eventId: string; name: string }> = {};
    for (const r of rows) if (!out[r.portfolio_ref]) out[r.portfolio_ref] = { eventId: r.event_id, name: nameOf.get(r.event_id) || 'a client’s event' };
    return out;
  })().catch((err) => {
    logQueryError('VendorCollections.filed', err, { vendorId }, 'graceful_degrade');
    return null;
  });

  const thumbsRead = Promise.all(
    portfolioRefs.map(async (key) => {
      try {
        const url = await displayUrlForStoredAsset(key);
        return url ? ([key, url] as const) : null;
      } catch (err) {
        logQueryError('VendorCollections.portfolioThumb', err, { vendorId, key });
        return null;
      }
    }),
  ).then((xs) => Object.fromEntries(xs.filter((x): x is readonly [string, string] => x !== null)));

  // ⭐ Your best work — the per-photo views the public page already counts (one read, the hero's own reader).
  const viewsRead = readPortfolioPhotoViews(supabase, vendorId);
  // 📍 WHERE AND WHAT (owner 2026-11-19, Search by place): each album event's venue and address, and which of the
  // shop's cards were booked at it — the SAME pairs Their work reads (`card_portfolio_booked_events`, service role;
  // the cards asked about are this shop's own, read above with its own client). Unread → null: albums as shipped.
  const eventFactsRead: Promise<{ byEvent: Map<string, EventFacts>; byService: Map<string, string> } | null> = Promise.all([cardsRead, albumsRead])
    .then(async ([c, a]) => {
      // 🔑 The cards were not read: which cards were booked where is UNKNOWN — unread, never "no card was booked there".
      if (c === null) return null;
      const albumEvents = [...new Set((a?.shown ?? []).map((p) => p.eventId))];
      const cardIds = (c?.perCard ?? []).map((x) => x.id);
      const titleOf = new Map((c?.perCard ?? []).map((x) => [x.id, (x.title ?? '').trim()] as const));
      const admin = createAdminClient();
      const pairsRes = cardIds.length ? await admin.rpc('card_portfolio_booked_events', { p_service_ids: cardIds }) : { data: [], error: null };
      if (pairsRes.error) {
        logQueryError('VendorCollections.eventPairs', pairsRes.error, { vendorId }, 'graceful_degrade');
        return null;
      }
      const pairs = (pairsRes.data ?? []) as Array<{ vendor_service_id: string; event_id: string }>;
      const eventIds = await onlyMyCrewDays(supabase, vendorId, [...albumEvents, ...pairs.map((p) => p.event_id)]);
      if (eventIds.length === 0) return { byEvent: new Map<string, EventFacts>(), byService: new Map<string, string>() };
      // The places as each client's page says them, behind the same gate: a fee that is due gives none.
      const listed = await readListedPlaces(vendorId, eventIds.map((eventId) => ({ eventId, booked: true })));
      const byEvent = new Map<string, EventFacts>();
      for (const id of eventIds) {
        const at = listed.get(id) ?? [];
        byEvent.set(id, { venue: shopPlaceNames(at), address: at.map((p) => p.address).filter(Boolean).join(' · ') || null, services: [] });
      }
      const places = new Map<string, Set<string>>();
      for (const p of pairs) {
        const f = byEvent.get(p.event_id);
        if (!f) continue;
        const title = titleOf.get(p.vendor_service_id);
        if (title && !f.services.includes(title)) f.services.push(title);
        const set = places.get(p.vendor_service_id) ?? new Set<string>();
        for (const w of [f.venue, f.address]) if (w) set.add(w);
        places.set(p.vendor_service_id, set);
      }
      return { byEvent, byService: new Map([...places.entries()].map(([id, set]) => [id, [...set].join(' · ')] as const)) };
    })
    .catch((err) => {
      logQueryError('VendorCollections.eventFacts', err, { vendorId }, 'graceful_degrade');
      return null;
    });
  // 📍 An inspiration look tagged from an event's files says its event ("Wedding · Taal Vista Hotel · Sep 2026").
  // `'unread'` = the read itself failed (said on screen); null = there are simply no looks to tag.
  const lookLinesRead: Promise<Map<string, string> | null | 'unread'> = looksRead
    .then(async (looks) => {
      if (!Array.isArray(looks) || looks.length === 0) return null;
      // 🔑 The RPC RESOLVES with `{ error }` — it does not throw — so the refusal is `null` here, never the `catch` below.
      const lines = await readTagEventLinesOrUnread(supabase, looks.map((l) => l.id));
      if (lines === null) return 'unread' as const;
      return new Map([...lines.entries()].filter(([, v]) => v.line).map(([id, v]) => [id, v.line!] as const));
    })
    .catch((err) => {
      logQueryError('VendorCollections.lookLines', err, { vendorId }, 'graceful_degrade');
      return 'unread' as const;
    });
  // 🖼 Row 1 (Portfolio, simpler): couples' opens per service card — the SAME count Shop › Analytics draws
  // (`service_card_opens`, 12 months) — and the albums this shop opened last. Each fails on its own into null.
  const cardOpensRead: Promise<Record<string, number> | null> = Promise.resolve(supabase.rpc('service_card_opens', { p_vendor_profile_id: vendorId }))
    .then(({ data, error }) => {
      if (error) {
        logQueryError('VendorCollections.cardOpens', error, { vendorId }, 'graceful_degrade');
        return null;
      }
      const out: Record<string, number> = {};
      for (const r of (data ?? []) as Array<{ vendor_service_id: string; opens_12m: number | string | null }>) out[r.vendor_service_id] = Number(r.opens_12m ?? 0);
      return out;
    })
    .catch((err) => {
      logQueryError('VendorCollections.cardOpens', err, { vendorId }, 'graceful_degrade');
      return null;
    });
  const albumOpensRead: Promise<Record<string, string> | null> = Promise.resolve(
    supabase.from('vendor_album_opens').select('album_kind, album_key, opened_at').eq('vendor_profile_id', vendorId).order('opened_at', { ascending: false }).limit(200),
  )
    .then(({ data, error }) => {
      if (error) {
        logQueryError('VendorCollections.albumOpens', error, { vendorId }, 'graceful_degrade');
        return null;
      }
      return Object.fromEntries(((data ?? []) as Array<{ album_kind: string; album_key: string; opened_at: string }>).map((r) => [`${r.album_kind}:${r.album_key}`, r.opened_at]));
    })
    .catch((err) => {
      logQueryError('VendorCollections.albumOpens', err, { vendorId }, 'graceful_degrade');
      return null;
    });
  // The service cards' first photos, presigned beside the rest (chained on the cards read only).
  const cardThumbsRead = cardsRead.then(async (c) => {
    if (!c) return [] as string[];
    const urls = await Promise.all(
      c.previewKeys.map((key) =>
        displayUrlForStoredAsset(key).catch((err) => {
          logQueryError('VendorCollections.cardThumb', err, { vendorId, key });
          return null;
        }),
      ),
    );
    return urls.filter((u): u is string => Boolean(u));
  });
  // 💸 THE OVERDUE TOP-UPS (owner 2026-11-12, booking-fee top-up): an event whose top-up is past its event day and
  // unsettled draws its album greyed — event id → its pay page. A held top-up greys nothing; a failed read greys nothing.
  const unlistedRead: Promise<Map<string, string>> = fetchDueFeeBills(supabase, userId, vendorId)
    .then((bills) => {
      const out = new Map<string, string>();
      if (bills === FEE_BILLS_UNREADABLE) return out;
      for (const b of overdueTopUps(bills, manilaToday())) if (b.eventId && !out.has(b.eventId)) out.set(b.eventId, feePayHref(b));
      return out;
    })
    .catch((err) => {
      logQueryError('VendorCollections.topUps', err, { vendorId }, 'graceful_degrade');
      return new Map<string, string>();
    });
  const [own, cards, albumsFull, ownShots, delivered, ig, moodboard, portfolioDisplayMap, cardThumbs, pool, stories, looks, papicOn, albumUrls, cardAlbums] =
    await Promise.all([
      ownRead,
      cardsRead,
      albumsRead,
      ownRead2,
      deliveredRead,
      igRead,
      moodRead,
      thumbsRead,
      cardThumbsRead,
      poolRead,
      storiesRead,
      looksRead,
      papicRead,
      albumUrlsRead,
      cardAlbumsRead,
    ]);
  const albums = albumsFull ? { photos: albumsFull.photos, events: albumsFull.events } : null;
  const thisYear = Number(new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 4));

  const saved = pageSavedFrom(micrositeFromRow(own), (profile.services ?? []) as string[], portfolioRefs);
  // 🔓 No portfolio count since 2026-11-23 (owner: storage is the only limit) — so no allowance, cap or wallet read here.
  const [views, cardOpens, albumOpens, eventFacts, lookLines, filed] = await Promise.all([viewsRead, cardOpensRead, albumOpensRead, eventFactsRead, lookLinesRead, filedRead]);

  return {
    vendorId,
    saved,
    input: {
      page: { photos: portfolioRefs.length, videos: galleryVideoLinks.length, shown: saved.sections.portfolio },
      cards: cards ? { cards: cards.cards, photos: cards.photos, videos: cards.videos } : null,
      albums,
      own: ownShots,
      delivered,
      instagram: ig.unavailable
        ? null
        : {
            configured: igConfigured,
            connected: ig.connection?.status === 'connected',
            posts: ig.media.length,
            shown: ig.media.filter((m) => m.showOnProfile).length,
            postsAtLeast: ig.media.length >= IG_LIMIT,
          },
      moodboard,
    },
    portfolioRefs,
    portfolioDisplayMap,
    galleryVideoLinks,
    videoTitles: own ? videoTitlesOf(own.gallery_video_titles) : null,
    igConfigured,
    igConnection: ig.connection,
    igMedia: ig.media,
    igUnavailable: ig.unavailable,
    libraryOpen: access.allowed,
    best: bestWorkOf(portfolioRefs, portfolioDisplayMap, views),
    placesUnread: eventFacts === null || lookLines === 'unread',
    albumStats: {
      serviceOpens: cardOpens,
      // Only the photos on the page right now count toward its album (a removed photo's views are not this album's).
      pageViews: views === null ? null : portfolioRefs.reduce((sum, k) => sum + (views.get(k) ?? 0), 0),
      opened: albumOpens,
    },
    select: {
      refByUrl: Object.fromEntries([
        ...Object.entries(portfolioDisplayMap).map(([key, url]) => [url, key] as const),
        ...(cardAlbums ?? []).flatMap((c) => c.pairs.map(([key, url]) => [url, key] as const)),
        ...(albumUrls ?? []).flatMap((a) => (a.url ? [[a.url, a.ref] as const] : [])),
      ]),
      filed,
      // Every card is a group a photo can move to — one with no photo yet too (it is not an album, but it is a card).
      targets: moveTargets(COLLECTION_SECTION_NAME.page, cards ? cards.perCard.map((c) => ({ id: c.id, title: c.title })) : []),
    },
    sectionOrder: own && Array.isArray(own.portfolio_section_order) ? (own.portfolio_section_order as string[]) : null,
    groups: {
      events:
        albumUrls === null
          ? null
          : eventAlbums(albumUrls, pool ?? [], {
              thisYear,
              // The album's own screen (Put on my page, import) opens only while the Papic flag is on.
              albumHref: papicOn ? (id) => `/vendor-dashboard/on-the-day/live/${id}/papic#portfolio` : null,
              unlisted: await unlistedRead,
              facts: eventFacts?.byEvent ?? null,
            }),
      services: cardAlbums === null ? null : serviceAlbums(cardAlbums, eventFacts?.byService ?? null),
      inspiration: looks === 'off' ? 'off' : looks === null ? null : inspirationAlbums(looks, lookLines === 'unread' ? null : lookLines),
      stories:
        stories === null
          ? null
          : stories.map((st) => ({
              eventId: st.eventId,
              slug: st.slug,
              hostNames: st.hostNames,
              line: [st.city, st.dateLabel].filter(Boolean).join(' · '),
            })),
    },
    previews: {
      page: { urls: portfolioRefs.map((k) => portfolioDisplayMap[k]).filter((u): u is string => Boolean(u)).slice(0, ALBUM_PREVIEW), total: portfolioRefs.length },
      ...(cards ? { cards: { urls: cardThumbs, total: cards.photos } } : {}),
      ...(ig.unavailable
        ? {}
        : { instagram: { urls: ig.media.map((m) => m.displayUrl).filter((u): u is string => Boolean(u)).slice(0, ALBUM_PREVIEW), total: ig.media.length } }),
    },
  };
}
