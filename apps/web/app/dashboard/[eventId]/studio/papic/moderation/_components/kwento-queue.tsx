import { MessageCircleHeart } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveStillRef } from '@/lib/papic-display-ref';
import { KwentoQueueControls, type KwentoRow } from './kwento-queue-controls';

import { InfoTip } from '@/app/_components/info-tip';
/**
 * Kwento review queue (0012 § Kwento · P2) — the couple sees EVERY message
 * immediately (pending/flagged first); `pending` gates only public surfaces.
 * One-tap "Show on wall" is the owner-locked gate to the projector
 * (wall_approve_caption RPC; flagged is never wall-eligible — DB CHECK).
 * Rendered ONLY after the page's couple gate (this component trusts it).
 */
export async function KwentoQueue({ eventId }: { eventId: string }) {
  const admin = createAdminClient();

  // ⚠ THIS QUEUE IS THE ONLY PLACE GUEST MESSAGES ARE READ AND APPROVED.
  // ⚠ Supabase RESOLVES with { error } rather than throwing, so a refusal
  // ⚠ arrives as `data: null`, `?? []` empties it, the block returns null, and
  // ⚠ the couple sees an event where nobody wrote anything — while messages
  // ⚠ sit unreviewed and never reach the wall.
  const { data: messages, error: messagesError } = await admin
    .from('photo_messages')
    .select(
      'message_id, source_table, source_id, guest_id, body_text, status, moderation_state, moderation_labels, wall_eligible, hide_from_wall, submitted_at, edited_at',
    )
    .eq('event_id', eventId)
    .is('hard_deleted_at', null)
    .is('user_deleted_at', null)
    .order('submitted_at', { ascending: false })
    .limit(60);

  if (messagesError) {
    logQueryError(
      'KwentoQueue.messages',
      messagesError,
      { event_id: eventId },
      'graceful_degrade',
    );
    return (
      <div role="alert">
        <InfoTip labelAs="p" label="We couldn&rsquo;t load your guests&rsquo; messages. This does not mean nobody has written one, and nothing has been shown on Memory lane without you." labelNode={<><strong className="text-ink"> We couldn&rsquo;t load your guests&rsquo; messages. </strong>{' '} This does not mean nobody has written one, and nothing has been shown on Memory lane without you.</>} labelClassName="rounded-2xl border-t-[3px] border-mulberry/70 bg-mulberry/5 p-4 text-sm text-ink/70" align="start">
          Reload in a moment.
        </InfoTip>
      </div>
    );
  }
  const rows = messages ?? [];
  if (rows.length === 0) return null;

  // Author names. A refusal here costs a name, not a message — every row still
  // renders, under the "A guest" fallback already written below.
  const guestIds = [...new Set(rows.map((r) => r.guest_id as string))];
  const { data: guests, error: guestsError } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name, display_name')
    .in('guest_id', guestIds);
  if (guestsError) {
    logQueryError(
      'KwentoQueue.authorNames',
      guestsError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const nameOf = new Map(
    (guests ?? []).map((g) => [
      g.guest_id as string,
      (g.display_name as string) || `${g.first_name ?? ''} ${g.last_name ?? ''}`.trim() || 'A guest',
    ]),
  );

  // Anchor thumbnails (both capture tables).
  const guestCapIds = rows
    .filter((r) => r.source_table === 'papic_guest_captures')
    .map((r) => r.source_id as string);
  const seatIds = rows
    .filter((r) => r.source_table === 'papic_photos')
    .map((r) => r.source_id as string);
  // The anchor is always a THUMBNAIL (a still), so each row resolves through
  // resolveStillRef — for a clip that's the poster (never the raw MP4), for a
  // photo the thumb/display derivative (never the dropped original after the
  // 90-day sweep). Derivative + type + full_res_dropped_at columns are selected
  // so the resolver has what it needs.
  type GuestCapAnchor = {
    capture_id: string;
    r2_object_key: string | null;
    display_r2_key: string | null;
    thumb_r2_key: string | null;
    poster_r2_key: string | null;
    media_type: string | null;
    full_res_dropped_at: string | null;
  };
  type SeatAnchor = {
    photo_id: string;
    r2_object_key: string | null;
    display_r2_key: string | null;
    thumb_r2_key: string | null;
    poster_r2_key: string | null;
    photo_type: string | null;
    full_res_dropped_at: string | null;
  };
  const [{ data: caps, error: capsError }, { data: seats, error: seatsError }] = await Promise.all([
    guestCapIds.length
      ? admin
          .from('papic_guest_captures')
          .select(
            'capture_id, r2_object_key, display_r2_key, thumb_r2_key, poster_r2_key, media_type, full_res_dropped_at',
          )
          .in('capture_id', guestCapIds)
          // A photo its guest deleted leaves no picture; the words on it stay.
          .is('guest_deleted_at', null)
      : Promise.resolve({ data: [] as GuestCapAnchor[], error: null }),
    seatIds.length
      ? admin
          .from('papic_photos')
          .select(
            'photo_id, r2_object_key, display_r2_key, thumb_r2_key, poster_r2_key, photo_type, full_res_dropped_at',
          )
          .in('photo_id', seatIds)
          .is('guest_deleted_at', null)
      : Promise.resolve({ data: [] as SeatAnchor[], error: null }),
  ]);
  if (capsError) {
    logQueryError('KwentoQueue.caps', capsError, { event_id: eventId }, 'graceful_degrade');
  }
  if (seatsError) {
    logQueryError('KwentoQueue.seats', seatsError, { event_id: eventId }, 'graceful_degrade');
  }
  const refOf = new Map<string, string | null>([
    ...((caps ?? []) as GuestCapAnchor[]).map(
      (c) =>
        [
          c.capture_id,
          resolveStillRef({
            media_type: c.media_type,
            r2_object_key: c.r2_object_key,
            display_r2_key: c.display_r2_key,
            thumb_r2_key: c.thumb_r2_key,
            poster_r2_key: c.poster_r2_key,
            full_res_dropped_at: c.full_res_dropped_at,
          }),
        ] as const,
    ),
    ...((seats ?? []) as SeatAnchor[]).map(
      (p) =>
        [
          p.photo_id,
          resolveStillRef({
            photo_type: p.photo_type,
            r2_object_key: p.r2_object_key,
            display_r2_key: p.display_r2_key,
            thumb_r2_key: p.thumb_r2_key,
            poster_r2_key: p.poster_r2_key,
            full_res_dropped_at: p.full_res_dropped_at,
          }),
        ] as const,
    ),
  ]);

  const enriched: KwentoRow[] = await Promise.all(
    rows.map(async (r) => ({
      messageId: r.message_id as string,
      body: r.body_text as string,
      author: nameOf.get(r.guest_id as string) ?? 'A guest',
      guestId: r.guest_id as string,
      status: r.status as KwentoRow['status'],
      moderation: r.moderation_state as KwentoRow['moderation'],
      labels: ((r.moderation_labels as { labels?: string[] } | null)?.labels ?? []) as string[],
      onWall: Boolean(r.wall_eligible) && !r.hide_from_wall,
      edited: Boolean(r.edited_at),
      thumbUrl: await displayUrlForStoredAsset(refOf.get(r.source_id as string) ?? null, {
        ttlSeconds: 60 * 30,
      }),
    })),
  );

  // Pending + flagged first — the review queue ordering.
  enriched.sort((a, b) => {
    const weight = (x: KwentoRow) =>
      x.status === 'pending' ? (x.moderation === 'flagged' ? 0 : 1) : 2;
    return weight(a) - weight(b);
  });

  return (
    <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        <MessageCircleHeart aria-hidden className="h-4.5 w-4.5 text-terracotta" strokeWidth={2} />
        Photo Notes — stories from your guests
      </h2>
      <InfoTip labelAs="p" label="Messages your guests wrote on their photos." labelClassName="text-sm text-ink/70" className="mt-1" align="start">
        Approve to publish; one tap
        sends a sweet one to Memory lane. Flagged messages stay hidden until
        you decide.
      </InfoTip>
      <KwentoQueueControls eventId={eventId} rows={enriched} />
    </section>
  );
}
