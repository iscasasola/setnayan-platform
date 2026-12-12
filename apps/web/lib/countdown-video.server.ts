/**
 * apps/web/lib/countdown-video.server.ts — ⏳ THE COUNTDOWN VIDEO PAGE'S ONE READ (owner, planning session 7 Dec 2026).
 *
 * `/dashboard/[eventId]/memories/countdown` reads everything it draws here, in ONE batch (`Promise.all`):
 *
 *   · the event — its date (and last day, and whether the date is a real day), its names, its motif colour and the
 *     Event Hub's own photos (`events.our_photos`);
 *   · the saved set-up (`event_countdown_videos`, the couple's own row under RLS);
 *   · the Event Ultra gate — the shipped one, `eventUltraActive` (lib/event-ultra-gates.ts), never a new flag;
 *   · the Story gallery's uploads (`event_editorial.draft_json.galleryUploads`, read with the admin client exactly as
 *     the Story editor reads it: the composer owns that row);
 *   · the event type's words (two named people or one celebrant), for the names at 0:00.
 *
 * Event Ultra's price for the 🔒 lock is read from the customer catalogue (`platform_retail_catalog_v2` →
 * `planPricesFrom`) only when the event is not on Event Ultra. Never a typed figure: an unread price names no price.
 *
 * 🧾 HONEST READS: a refused event read or a refused set-up read is `read-failed`, never "no photos yet" — a couple
 * who saved 60 photos must never be shown an empty grid they could then save over. A refused gallery read is kept
 * as `galleryRead: false` (the grid still opens on what was saved; the page says the Story photos could not be read).
 */
import 'server-only';
import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventUltraActive } from '@/lib/event-ultra-gates';
import { manilaTodayISO } from '@/lib/event-board';
import { resolveProfileByEvent } from '@/lib/event-type-profile';
import { hasTwoNamedPeople } from '@/lib/two-named-people';
import { splitCoupleNames } from '@/lib/split-names';
import { getPrimaryColor, sanitizeRolePalette } from '@/lib/mood-board';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRefs } from '@/lib/site-media-ref';
import { fetchV2CustomerCatalogRead } from '@/lib/v2-catalog';
import { planPricesFrom } from '@/lib/event-plans';
import { countdownGround, isCountdownShape, namesAtZero, type CountdownShape } from '@/lib/countdown-video';
import { countdownVideoWindow, type CountdownWindow } from '@/lib/countdown-video-window';
import { type CountdownFile, type CountdownSupplier } from '@/lib/countdown-video-file';
import { PAGE_TTL_SECONDS, readCountdownSuppliers, signCountdownVideo, viewerCoupleOrAdmin } from '@/lib/countdown-video-file.server';
import {
  cleanCountdownPhotos,
  prefillCountdownPhotos,
  type CountdownPhoto,
} from '@/lib/countdown-video-photos';

export type CountdownSetup = {
  photos: CountdownPhoto[];
  orderedByHand: boolean;
  caption: string | null;
  shape: CountdownShape;
  /** False = nothing saved yet: the grid is the pre-fill from the Hub and the Story gallery. */
  saved: boolean;
};

/** What every frame is painted with, whatever the state: the ground, the names at 0:00. */
export type CountdownLook = {
  /** The ground the prints sit on: the event's motif colour, or ivory. */
  ground: string;
  /** The names shown at 0:00, in the event's own order. */
  names: string[];
};

export type CountdownPageRead =
  /** A read the page needs was refused. Never drawn as an empty grid. */
  | { kind: 'read-failed'; what: string }
  /**
   * Not on Event Ultra: the 🔒 lock, with a still of the couple's own photos as its preview. `ultraPricePhp` null with
   * `priceRead: false` = the catalogue could not be read ("Couldn't read"); null with `priceRead: true` = not on sale.
   */
  | {
      kind: 'locked';
      ultraPricePhp: number | null;
      priceRead: boolean;
      look: CountdownLook;
      previewUrls: string[];
    }
  | {
      kind: 'ultra';
      window: CountdownWindow;
      setup: CountdownSetup;
      /** Display URL per photo ref (presigned media reads, the same signer every Hub photo uses). */
      photoUrls: Record<string, string>;
      /** False = the Story gallery's photos could not be read; the grid opens without them and says so. */
      galleryRead: boolean;
      look: CountdownLook;
      file: CountdownFile;
      /** The booked lights-and-sounds suppliers on Setnayan. `ok: false` = not read, NOT "none booked". */
      suppliers: { rows: CountdownSupplier[]; ok: boolean };
    };

/** How many photos the lock's still shows — the widest board's prints. */
const LOCK_PREVIEW_PHOTOS = 5;

async function signAll(refs: readonly string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    refs.map(async (ref) => {
      try {
        const url = await displayUrlForStoredAsset(ref);
        if (url) out[ref] = url;
      } catch {
        /* a photo that cannot be signed draws as "couldn't load" on its tile, never as a blank */
      }
    }),
  );
  return out;
}

const EVENT_COLUMNS =
  'event_id, display_name, event_date, event_end_date, event_date_precision, role_palette, our_photos';
const SETUP_COLUMNS =
  'photos, ordered_by_hand, caption, shape, video_r2_key, video_shape, video_bytes, rendered_at, video_deleted_at, sent_to';

const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0) : [];

/** The Story gallery's uploads — `{ refs, ok }`; `ok: false` = refused or unreachable, NOT "none". */
async function readGalleryUploads(eventId: string): Promise<{ refs: string[]; ok: boolean }> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('event_editorial')
      .select('draft_json')
      .eq('event_id', eventId)
      .maybeSingle();
    if (error) {
      logQueryError('CountdownVideo.gallery', error, { event_id: eventId });
      return { refs: [], ok: false };
    }
    const draft = data?.draft_json && typeof data.draft_json === 'object' ? (data.draft_json as Record<string, unknown>) : {};
    return { refs: strs(draft.galleryUploads), ok: true };
  } catch {
    return { refs: [], ok: false };
  }
}

/** The page's one read. Cached per request so the page and its metadata share it. */
export const readCountdownVideoPage = cache(async (eventId: string): Promise<CountdownPageRead> => {
  const supabase = await eventEntitlementClient(eventId);
  const [eventRes, setupRes, ultra, gallery, profile] = await Promise.all([
    supabase.from('events').select(EVENT_COLUMNS).eq('event_id', eventId).maybeSingle(),
    supabase.from('event_countdown_videos').select(SETUP_COLUMNS).eq('event_id', eventId).maybeSingle(),
    eventUltraActive(supabase, eventId),
    readGalleryUploads(eventId),
    resolveProfileByEvent(eventId).catch(() => null),
  ]);

  if (eventRes.error || !eventRes.data) {
    if (eventRes.error) logQueryError('CountdownVideo.event', eventRes.error, { event_id: eventId });
    return { kind: 'read-failed', what: 'your event' };
  }

  const ev = eventRes.data as Record<string, unknown>;
  // `our_photos` is couple-writable website media: only the public bucket is ever signed (lib/site-media-ref).
  const ourPhotos = siteMediaServeRefs(ev.our_photos);
  const displayName = typeof ev.display_name === 'string' ? ev.display_name.trim() : '';
  const split = splitCoupleNames(displayName, profile ? hasTwoNamedPeople(profile) : true);
  const look: CountdownLook = {
    ground: countdownGround(getPrimaryColor(sanitizeRolePalette(ev.role_palette), 'reception')),
    names: namesAtZero([split.first, split.second ?? '']),
  };

  if (!ultra) {
    const preview = prefillCountdownPhotos(ourPhotos, gallery.refs)
      .slice(0, LOCK_PREVIEW_PHOTOS)
      .map((p) => p.ref);
    const [catalog, urls] = await Promise.all([fetchV2CustomerCatalogRead(), signAll(preview)]);
    return {
      kind: 'locked',
      ultraPricePhp: catalog.ok ? planPricesFrom(catalog.rows).ultra : null,
      priceRead: catalog.ok,
      look,
      previewUrls: preview.map((r) => urls[r]).filter((u): u is string => typeof u === 'string'),
    };
  }

  if (setupRes.error) {
    logQueryError('CountdownVideo.setup', setupRes.error, { event_id: eventId });
    return { kind: 'read-failed', what: 'your countdown photos' };
  }

  const row = setupRes.data as Record<string, unknown> | null;
  const setup: CountdownSetup = row
    ? {
        photos: cleanCountdownPhotos(row.photos, eventId, ourPhotos),
        orderedByHand: row.ordered_by_hand === true,
        caption: typeof row.caption === 'string' && row.caption.trim() ? row.caption : null,
        shape: isCountdownShape(row.shape) ? row.shape : '16:9',
        saved: true,
      }
    : {
        photos: prefillCountdownPhotos(ourPhotos, gallery.refs),
        orderedByHand: false,
        caption: null,
        shape: '16:9',
        saved: false,
      };

  const file: CountdownFile =
    row && typeof row.video_r2_key === 'string' && row.video_r2_key
      ? {
          kind: 'held',
          shape: isCountdownShape(row.video_shape) ? row.video_shape : null,
          bytes: typeof row.video_bytes === 'number' ? row.video_bytes : row.video_bytes != null ? Number(row.video_bytes) : null,
          madeAt: typeof row.rendered_at === 'string' ? row.rendered_at : null,
          downloadUrl: null,
        }
      : row && typeof row.video_deleted_at === 'string'
        ? { kind: 'deleted', deletedAt: row.video_deleted_at }
        : { kind: 'none' };
  const sentTo = row ? strs(row.sent_to) : [];
  const heldKey = file.kind === 'held' ? (row?.video_r2_key as string) : null;
  // 🔒 The file's own Download link is signed only for the couple (or an admin) — the same line every file door holds.
  const [photoUrls, suppliers, downloadUrl] = await Promise.all([
    signAll(setup.photos.map((p) => p.ref)),
    readCountdownSuppliers(supabase, eventId, sentTo),
    heldKey
      ? viewerCoupleOrAdmin(eventId).then((who) => (who ? signCountdownVideo(eventId, heldKey, PAGE_TTL_SECONDS) : null))
      : Promise.resolve(null),
  ]);
  if (file.kind === 'held') file.downloadUrl = downloadUrl;

  return {
    kind: 'ultra',
    window: countdownVideoWindow({
      eventDate: ev.event_date as string | null,
      eventEndDate: ev.event_end_date as string | null,
      precision: ev.event_date_precision as string | null,
      today: manilaTodayISO(),
    }),
    setup,
    photoUrls,
    galleryRead: gallery.ok,
    look,
    file,
    suppliers,
  };
});
