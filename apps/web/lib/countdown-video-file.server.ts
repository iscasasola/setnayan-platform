/**
 * apps/web/lib/countdown-video-file.server.ts — ⏳ THE COUNTDOWN VIDEO'S FINISHED FILE, ON THE SERVER (owner, planning
 * session 7 Dec 2026). The rules are lib/countdown-video-file.ts; this binds them to R2, the database and the chat.
 *
 *   · `presignCountdownUpload` — a single PUT URL for the MP4 the couple's browser just made (host · Event Ultra · open);
 *   · `finalizeCountdownUpload` — HEADs the object (its REAL size and type, never the browser's claim), records it with
 *     the service role, and deletes the file it replaces through the pinned executor (`cleanupDelete`);
 *   · `sendCountdownVideo` — posts the guarded link into the couple's chat with their BOOKED lights-and-sounds supplier
 *     (the shipped couple→supplier message, `sendChatMessageCore`, which notifies the shop) and remembers who has it;
 *   · `countdownDownloadUrl` — the one door to the file: the couple (or an admin), or a member of a shop the couple sent it to
 *     that is still booked; never once the event day has ended. A short-lived signed GET, saved as a download.
 *
 * Every refusal is a sentence the person can act on — never a blank, never a silent success.
 */
import 'server-only';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { logQueryError } from '@/lib/supabase/error-detect';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventUltraActive } from '@/lib/event-ultra-gates';
import { manilaTodayISO } from '@/lib/event-board';
import { R2_BUCKETS, r2HeadOutcome } from '@/lib/r2';
import { displayUrlForPrivateStoredAsset, presignUploadUrl } from '@/lib/uploads';
import { countdownVideoPolicy } from '@/lib/r2-client-ref';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { countdownVideoScope } from '@/lib/cleanup-delete-scope';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/vendor-funnel';
import { sendChatMessageCore } from '@/lib/chat-send';
import { siteOrigin } from '@/lib/site-origin';
import { isCountdownShape, type CountdownShape } from '@/lib/countdown-video';
import { countdownVideoWindow, type CountdownWindow } from '@/lib/countdown-video-window';
import { countdownVideoHref } from '@/lib/memories-keepsakes';
import {
  COUNTDOWN_VIDEO_BUCKET,
  COUNTDOWN_VIDEO_MAX_BYTES,
  countdownDownloadPath,
  countdownSendMessage,
  type CountdownSupplier,
  countdownVideoKey,
  isCountdownVideoKey,
  isLightsAndSoundBooking,
} from '@/lib/countdown-video-file';

type Refused = { ok: false; reason: string };
const TRY_AGAIN: Refused = { ok: false, reason: "We couldn't do that just now. Try again." };

/** The address a supplier's link opens — the guarded door, never the file itself. */
export function countdownDownloadLink(eventId: string): string {
  return `${siteOrigin()}${countdownDownloadPath(eventId)}`;
}

const EVENT_DATE_COLUMNS = 'event_date, event_end_date, event_date_precision';

function windowOf(ev: Record<string, unknown>): CountdownWindow {
  return countdownVideoWindow({
    eventDate: ev.event_date as string | null,
    eventEndDate: ev.event_end_date as string | null,
    precision: ev.event_date_precision as string | null,
    today: manilaTodayISO(),
  });
}

/**
 * 🔒 WHO MAY TOUCH THE FILE — the couple of this event, or an admin: the SAME two facts the table's RLS asks
 * (`current_couple_event_ids()`, `is_admin()`), so the page that saves the list and the doors that upload, replace, send
 * and download it can never disagree (controller review of #8846, 9 Dec 2026: coordinators and delegates are hosts, but
 * the save path was couple-only). Asked on the viewer's own session; a refused read is a "no".
 */
export async function viewerCoupleOrAdmin(eventId: string): Promise<'couple' | 'admin' | null> {
  const supabase = await createClient();
  const [couple, admin] = await Promise.all([supabase.rpc('current_couple_event_ids'), supabase.rpc('is_admin')]);
  if (couple.error) logQueryError('CountdownVideo.couple', couple.error, { event_id: eventId }, 'graceful_degrade');
  const ids = ((couple.data ?? []) as unknown[]).map((v) =>
    typeof v === 'string' ? v : (v as { current_couple_event_ids?: string } | null)?.current_couple_event_ids,
  );
  if (!couple.error && ids.includes(eventId)) return 'couple';
  if (admin.error) logQueryError('CountdownVideo.admin', admin.error, { event_id: eventId }, 'graceful_degrade');
  return !admin.error && admin.data === true ? 'admin' : null;
}

/** Couple (or admin) · Event Ultra · the countdown open today. The service client is handed back only once all three hold. */
async function openGate(eventId: string): Promise<
  | { ok: true; userId: string; service: Awaited<ReturnType<typeof eventEntitlementClient>> }
  | Refused
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: 'Sign in again, then try.' };
  const who = await viewerCoupleOrAdmin(eventId);
  if (!who) return { ok: false, reason: 'Only the couple can do this.' };
  // An admin who is not on the event has no host entitlement client (it refuses them) — the service role, as the
  // download door below already reads with.
  const service = who === 'couple' ? await eventEntitlementClient(eventId) : createAdminClient();
  const [ultra, ev] = await Promise.all([
    eventUltraActive(service, eventId),
    service.from('events').select(EVENT_DATE_COLUMNS).eq('event_id', eventId).maybeSingle(),
  ]);
  if (!ultra) return { ok: false, reason: 'The countdown video comes with Event Ultra.' };
  if (ev.error || !ev.data) {
    if (ev.error) logQueryError('CountdownVideo.gate.event', ev.error, { event_id: eventId }, 'will_throw');
    return TRY_AGAIN;
  }
  if (windowOf(ev.data as Record<string, unknown>).state !== 'open') {
    return { ok: false, reason: 'The countdown video is not open for this event today.' };
  }
  return { ok: true, userId: user.id, service };
}

/** A single PUT URL for the finished MP4. The key is minted here, under the event's own folder. */
export async function presignCountdownUpload(
  eventId: string,
  raw: { sizeBytes?: unknown; shape?: unknown },
): Promise<{ ok: true; uploadUrl: string; key: string } | Refused> {
  const gate = await openGate(eventId);
  if (!gate.ok) return gate;
  const size = Number(raw.sizeBytes);
  if (!Number.isInteger(size) || size <= 0) return TRY_AGAIN;
  if (size > COUNTDOWN_VIDEO_MAX_BYTES) return { ok: false, reason: 'That file is too large to keep. Make it again.' };
  if (!isCountdownShape(raw.shape)) return TRY_AGAIN;
  const key = countdownVideoKey(eventId, randomUUID());
  try {
    const uploadUrl = await presignUploadUrl({ bucket: R2_BUCKETS.threadFiles, key, contentType: 'video/mp4', sizeBytes: size });
    return { ok: true, uploadUrl, key };
  } catch (caught) {
    logQueryError('CountdownVideo.presign', caught, { event_id: eventId }, 'will_throw');
    return { ok: false, reason: "We couldn't reach storage just now. Try again." };
  }
}

/** The upload landed: check the object itself, record it, and let go of the file it replaces. */
export async function finalizeCountdownUpload(
  eventId: string,
  raw: { key?: unknown; shape?: unknown },
): Promise<{ ok: true } | Refused> {
  const gate = await openGate(eventId);
  if (!gate.ok) return gate;
  if (!isCountdownVideoKey(raw.key, eventId) || !isCountdownShape(raw.shape)) return TRY_AGAIN;
  const key = raw.key;
  const shape: CountdownShape = raw.shape;

  const head = await r2HeadOutcome({ bucket: R2_BUCKETS.threadFiles, key });
  if (head.kind !== 'present') {
    return { ok: false, reason: head.kind === 'absent' ? 'The upload did not arrive. Make it again.' : "We couldn't check the upload. Try again." };
  }
  const bytes = head.head.size;
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > COUNTDOWN_VIDEO_MAX_BYTES || head.head.contentType !== 'video/mp4') {
    return { ok: false, reason: 'That file is not the countdown video. Make it again.' };
  }

  const admin = createAdminClient();
  const prev = await admin.from('event_countdown_videos').select('video_r2_key').eq('event_id', eventId).maybeSingle();
  if (prev.error) {
    logQueryError('CountdownVideo.finalize.read', prev.error, { event_id: eventId }, 'will_throw');
    return TRY_AGAIN;
  }
  const { error } = await admin.from('event_countdown_videos').upsert(
    {
      event_id: eventId,
      video_r2_key: key,
      video_shape: shape,
      video_bytes: bytes,
      rendered_at: new Date().toISOString(),
      video_deleted_at: null,
      updated_by: gate.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'event_id' },
  );
  if (error) {
    logQueryError('CountdownVideo.finalize.write', error, { event_id: eventId }, 'will_throw');
    return TRY_AGAIN;
  }
  const old = (prev.data as { video_r2_key?: string | null } | null)?.video_r2_key ?? null;
  if (old && old !== key) {
    // The new file is recorded first, so a failed delete leaves an orphan the sweep can find — never a lost file.
    await cleanupDelete(`r2://${COUNTDOWN_VIDEO_BUCKET}/${old}`, countdownVideoScope(eventId)).catch((caught) =>
      logQueryError('CountdownVideo.finalize.replace', caught, { event_id: eventId }),
    );
  }
  revalidatePath(countdownVideoHref(eventId));
  return { ok: true };
}

/** The event's booked lights-and-sounds suppliers on Setnayan — `{ rows, ok }`; `ok: false` = not read, NOT "none". */
export async function readCountdownSuppliers(
  service: Awaited<ReturnType<typeof eventEntitlementClient>>,
  eventId: string,
  sentTo: readonly string[],
): Promise<{ rows: CountdownSupplier[]; ok: boolean }> {
  const { data, error } = await service
    .from('event_vendors')
    .select('vendor_name, category, category_key, marketplace_vendor_id, status')
    .eq('event_id', eventId)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
    .not('marketplace_vendor_id', 'is', null);
  if (error) {
    logQueryError('CountdownVideo.suppliers', error, { event_id: eventId });
    return { rows: [], ok: false };
  }
  const seen = new Set<string>();
  const rows: CountdownSupplier[] = [];
  for (const r of (data ?? []) as Array<Record<string, unknown>>) {
    const id = r.marketplace_vendor_id as string;
    if (!isLightsAndSoundBooking(r as { category?: string; category_key?: string }) || seen.has(id)) continue;
    seen.add(id);
    const name = typeof r.vendor_name === 'string' && r.vendor_name.trim() ? r.vendor_name.trim() : 'Your lights and sounds supplier';
    rows.push({ vendorProfileId: id, name, sent: sentTo.includes(id) });
  }
  return { rows, ok: true };
}

/** Send the file's link to a booked lights-and-sounds supplier, in the couple's chat with that shop. */
export async function sendCountdownVideo(eventId: string, raw: { vendorProfileId?: unknown }): Promise<{ ok: true } | Refused> {
  const gate = await openGate(eventId);
  if (!gate.ok) return gate;
  const vendorProfileId = typeof raw.vendorProfileId === 'string' ? raw.vendorProfileId : '';
  if (!vendorProfileId) return TRY_AGAIN;

  const row = await gate.service.from('event_countdown_videos').select('video_r2_key, sent_to').eq('event_id', eventId).maybeSingle();
  if (row.error) {
    logQueryError('CountdownVideo.send.read', row.error, { event_id: eventId }, 'will_throw');
    return TRY_AGAIN;
  }
  const r = row.data as { video_r2_key: string | null; sent_to: string[] | null } | null;
  if (!r?.video_r2_key) return { ok: false, reason: 'Make the video first, then send it.' };
  const sentTo = r.sent_to ?? [];

  const suppliers = await readCountdownSuppliers(gate.service, eventId, sentTo);
  if (!suppliers.ok) return TRY_AGAIN;
  if (!suppliers.rows.some((s) => s.vendorProfileId === vendorProfileId)) {
    return { ok: false, reason: 'Only your booked lights-and-sounds supplier can be sent the video.' };
  }

  const admin = createAdminClient();
  const opened = await admin
    .from('chat_threads')
    .upsert({ event_id: eventId, vendor_profile_id: vendorProfileId, created_by_user_id: gate.userId }, { onConflict: 'event_id,vendor_profile_id', ignoreDuplicates: true });
  if (opened.error) logQueryError('CountdownVideo.send.thread.open', opened.error, { event_id: eventId });
  const thread = await admin.from('chat_threads').select('thread_id').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).maybeSingle();
  const threadId = (thread.data as { thread_id?: string } | null)?.thread_id ?? null;
  if (thread.error || !threadId) {
    if (thread.error) logQueryError('CountdownVideo.send.thread', thread.error, { event_id: eventId }, 'will_throw');
    return TRY_AGAIN;
  }

  // Sent AS the couple, through the shipped chat send: its own gates, its own notice to the shop.
  const sent = await sendChatMessageCore(await createClient(), { threadId, body: countdownSendMessage(countdownDownloadLink(eventId)) });
  if (!sent.ok) return { ok: false, reason: sent.message };

  if (!sentTo.includes(vendorProfileId)) {
    const { error } = await admin
      .from('event_countdown_videos')
      .update({ sent_to: [...sentTo, vendorProfileId] })
      .eq('event_id', eventId);
    if (error) {
      // The message went; only the record of it did not. The shop's link checks this list, so say so.
      logQueryError('CountdownVideo.send.record', error, { event_id: eventId }, 'will_throw');
      return { ok: false, reason: "The message went, but we couldn't open the link for them. Send it again." };
    }
  }
  revalidatePath(countdownVideoHref(eventId));
  return { ok: true };
}

/** How long a link signed by the door lives: long enough to start a 25 MB download, short enough to die with the file. */
const DOOR_TTL_SECONDS = 10 * 60;
/** How long the couple's own Download link (signed when the page is read) lives before a refresh signs it again. */
export const PAGE_TTL_SECONDS = 60 * 60;

/**
 * Sign the private file through the private signer and the event's own policy (bucket + the event's countdown folder):
 * a key outside it is refused, never signed. Null = could not sign (said as such, never a dead link).
 */
export async function signCountdownVideo(eventId: string, key: string, ttlSeconds: number): Promise<string | null> {
  try {
    return await displayUrlForPrivateStoredAsset(`r2://${COUNTDOWN_VIDEO_BUCKET}/${key}`, countdownVideoPolicy(eventId), { ttlSeconds });
  } catch (caught) {
    logQueryError('CountdownVideo.sign', caught, { event_id: eventId }, 'will_throw');
    return null;
  }
}

/**
 * The one door to the file. The couple of the event (or an admin), or a member of a shop the couple sent it to that is still booked —
 * and only until the event day ends. A short-lived signed GET that saves the file.
 */
export async function countdownDownloadUrl(eventId: string): Promise<{ ok: true; url: string } | { ok: false; status: number; reason: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, status: 401, reason: 'Sign in to Setnayan to download the countdown video.' };

  const admin = createAdminClient();
  const [rowRes, evRes] = await Promise.all([
    admin.from('event_countdown_videos').select('video_r2_key, video_shape, sent_to').eq('event_id', eventId).maybeSingle(),
    admin.from('events').select(EVENT_DATE_COLUMNS).eq('event_id', eventId).maybeSingle(),
  ]);
  if (rowRes.error || evRes.error) {
    logQueryError('CountdownVideo.download.read', rowRes.error ?? evRes.error, { event_id: eventId }, 'will_throw');
    return { ok: false, status: 503, reason: "We couldn't open the countdown video just now. Try again." };
  }
  const row = rowRes.data as { video_r2_key: string | null; video_shape: string | null; sent_to: string[] | null } | null;
  const ev = evRes.data as Record<string, unknown> | null;
  if (!ev) return { ok: false, status: 404, reason: 'This countdown video is not here.' };
  const state = windowOf(ev).state;
  if (state === 'no-date') {
    // No set day: the file is closed (`countdownVideoFileExpired`) — and the sweep deletes it.
    return { ok: false, status: 410, reason: 'This countdown video is closed: the event no longer has a set day.' };
  }
  if (state === 'ended' || !row?.video_r2_key) {
    return { ok: false, status: 410, reason: 'This countdown video was deleted after the event day, as planned.' };
  }

  let allowed = (await viewerCoupleOrAdmin(eventId)) !== null;
  if (!allowed) {
    const sentTo = row.sent_to ?? [];
    const supabase = await createClient();
    const mine = await supabase.rpc('current_vendor_profile_ids');
    const shops = ((mine.data ?? []) as unknown[]).map((v) => (typeof v === 'string' ? v : (v as { current_vendor_profile_ids?: string })?.current_vendor_profile_ids)).filter(
      (v): v is string => typeof v === 'string' && sentTo.includes(v),
    );
    if (mine.error) {
      logQueryError('CountdownVideo.download.shops', mine.error, { event_id: eventId }, 'will_throw');
      return { ok: false, status: 503, reason: "We couldn't open the countdown video just now. Try again." };
    }
    if (shops.length > 0) {
      const booked = await admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', eventId)
        .in('marketplace_vendor_id', shops)
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
        .limit(1);
      if (booked.error) {
        logQueryError('CountdownVideo.download.booked', booked.error, { event_id: eventId }, 'will_throw');
        return { ok: false, status: 503, reason: "We couldn't open the countdown video just now. Try again." };
      }
      allowed = (booked.data ?? []).length > 0;
    }
  }
  if (!allowed) return { ok: false, status: 403, reason: 'This countdown video was not sent to you.' };

  const url = await signCountdownVideo(eventId, row.video_r2_key, DOOR_TTL_SECONDS);
  if (!url) return { ok: false, status: 503, reason: "We couldn't open the countdown video just now. Try again." };
  return { ok: true, url };
}
