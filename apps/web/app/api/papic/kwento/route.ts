import { NextResponse, after } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventKwentoEnabled } from '@/lib/kwento-access';
import { eventPapicActive } from '@/lib/papic-seats';
import { moderateKwentoText } from '@/lib/kwento-moderation';
import { emitNotification } from '@/lib/notification-emit';
import { logQueryError } from '@/lib/supabase/error-detect';
import { routes } from '@/lib/routes';

// POST /api/papic/kwento — a zero-account guest writes the story behind one
// of their captures (Kwento P1, 0012 § Kwento; owner-locked: text-only, free
// for every guest).
//
// Auth: the setnayan_guest_session JWT cookie (the shipped zero-account
// model) — guests have no auth.uid(), so the write goes through the
// service-role-only submit_photo_message RPC, which owns the integrity rules
// (anchor-same-event, block lever, 10/event cap, 3-per-60s burst, the
// one-caption-per-photo upsert with edit-resets-moderation).
//
// Two voice depths:
//   flash — ≤50 chars, fires immediately after a capture; clean Tier-1 auto-walls
//            after 5 seconds (coordinator kill-switch only, no couple approval).
//            Skips the kwento_flagged email on clean (Flash inbox is noise-free).
//   story — ≤280 chars, the existing couple-review path; debounced batch email.
//
// Tier-1 moderation runs HERE, synchronously, before the RPC: 'blocked' is
// rejected inline and never stored; 'flagged' stores couple-only (never
// wall-eligible — the DB CHECK backstops); 'clean' proceeds.

export const dynamic = 'force-dynamic';

// Notification debounce: skip kwento_story_batch email if one was sent in the
// last 10 minutes for this event (avoids per-message spam during a live reception).
const STORY_NOTIFY_DEBOUNCE_MS = 10 * 60 * 1000;

// Same window, but NO events column: the debounce reads the notification rows
// this notice itself writes (type + related_url + created_at). A reception can
// auto-wall dozens of clean Flash captures in minutes, and
// kwento_flash_auto_walled is an in-app audit-trail notice (never emailed —
// not on the EMAIL allowlist), not a per-message alert. A stamp column on
// `events` would have needed its own grant + events_host rebuild for a value
// only the admin client ever reads.
const FLASH_WALL_NOTIFY_DEBOUNCE_MS = 10 * 60 * 1000;

const FRIENDLY: Record<string, { status: number; error: string }> = {
  'kwento:blocked': { status: 403, error: 'messaging_disabled' },
  'kwento:cap': { status: 429, error: 'limit_reached' },
  'kwento:burst': { status: 429, error: 'too_fast' },
  'kwento:edit_limit': { status: 409, error: 'edit_limit' },
  'kwento:baked': { status: 409, error: 'already_in_keepsake' },
  'kwento:invalid_anchor': { status: 400, error: 'bad_photo' },
  'kwento:invalid_body': { status: 400, error: 'bad_message' },
};

export async function POST(req: Request) {
  // 🐛 (owner bug 2026-12-03): the camera names its event; a pass for another event is not this guest here.
  const askedEvent = new URL(req.url).searchParams.get('event');
  const session = await readGuestSession(askedEvent ? { eventId: askedEvent } : undefined);
  if (!session || (askedEvent && session.event_id !== askedEvent)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // Kwento is FREE for every event (owner 2026-08-21: "kwento is free"), so
  // `eventKwentoEnabled` now answers true everywhere — it routes through
  // `eventSkuActive`, which short-circuits on FREE_FOR_ALL_SKUS. It was
  // paid-to-unlock from 2026-06-26, with events predating the 2026-06-27
  // cutover grandfathered; that grandfathering branch is now moot rather than
  // wrong, and it costs nothing to leave standing.
  //
  // 🔑 THE CHECK STAYS. It is the one place this rule is enforced, and removing
  // it would mean a future reversal had to find every gate again instead of
  // flipping one set.
  const admin = createAdminClient();
  if (!(await eventKwentoEnabled(admin, session.event_id))) {
    return NextResponse.json({ error: 'feature_not_owned' }, { status: 403 });
  }
  // Kwento is a Papic ADD-ON — it also requires Papic active (owner 2026-06-26).
  // Checked only after KWENTO ownership (saves the read for non-owners).
  // eventPapicActive counts bundle owners, so a Complete/Unlock-all buyer passes.
  if (!(await eventPapicActive(admin, session.event_id))) {
    return NextResponse.json({ error: 'feature_not_owned' }, { status: 403 });
  }

  let body: { captureId?: string; body?: string; consent?: boolean; voiceDepth?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  const captureId = body.captureId?.trim();
  const text = (body.body ?? '').trim();
  const voiceDepth: 'flash' | 'story' =
    body.voiceDepth === 'flash' ? 'flash' : 'story';

  const maxLen = voiceDepth === 'flash' ? 50 : 280;
  if (!captureId || text.length < 1 || text.length > maxLen) {
    return NextResponse.json({ error: 'bad_message' }, { status: 400 });
  }

  // RA 10173: consent is captured on EVERY message — no tick, no send.
  // Flash is covered by the consent the guest gave when claiming their Papic
  // session, so the caller may omit it for Flash (we accept consent=true OR
  // voiceDepth=flash). Story always requires explicit consent.
  if (voiceDepth === 'story' && body.consent !== true) {
    return NextResponse.json({ error: 'consent_required' }, { status: 400 });
  }

  const verdict = moderateKwentoText(text);
  if (verdict.state === 'blocked') {
    // Never stored. Warm inline rejection — the guest rephrases.
    return NextResponse.json({ error: 'keep_it_sweet' }, { status: 422 });
  }

  const { data, error } = await admin.rpc('submit_photo_message', {
    p_guest_id: session.guest_id,
    p_source_table: 'papic_guest_captures',
    p_source_id: captureId,
    p_body: text,
    p_prompt: null,
    p_moderation_state: verdict.state,
    p_moderation_labels: verdict.labels.length ? { labels: verdict.labels } : null,
    p_voice_depth: voiceDepth,
  });

  if (error) {
    const known = Object.keys(FRIENDLY).find((k) => error.message.includes(k));
    const friendly = known ? FRIENDLY[known] : undefined;
    if (friendly) {
      return NextResponse.json({ error: friendly.error }, { status: friendly.status });
    }
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | { message_id?: string; moderation_state?: string }
    | undefined;
  const state = row?.moderation_state ?? verdict.state;
  const messageId = row?.message_id ?? null;

  // Post-response side effects — cron-free via after().
  if (voiceDepth === 'flash' && state === 'clean') {
    // Flash + clean: auto-wall after 5 seconds unless the coordinator kills it.
    // The coordinator can tap "Kill" in the live console within that window.
    // If kwento_flash_auto_wall is OFF for this event, Flash behaves like Story.
    after(async () => {
      try {
        const { data: evt } = await admin
          .from('events')
          .select('kwento_flash_auto_wall')
          .eq('event_id', session.event_id)
          .maybeSingle();

        if (evt?.kwento_flash_auto_wall === false) return; // coordinator disabled auto-wall

        if (!messageId) return;

        await new Promise((resolve) => setTimeout(resolve, 5000));

        // Re-check: did the coordinator kill it during the 5-second window?
        const { data: msg } = await admin
          .from('photo_messages')
          .select('status, hide_from_wall')
          .eq('message_id', messageId)
          .maybeSingle();

        if (!msg || msg.hide_from_wall || msg.status === 'rejected') return;

        // The database decides again (switch on, still waiting, clean, not hidden). The couple is told only of a Flash
        // that really went up; one that did not waits in their list.
        const { data: posted, error: postErr } = await admin.rpc('wall_approve_caption', { p_message_id: messageId });
        if (postErr) {
          logQueryError('kwento flash auto-wall: post', postErr, { event_id: session.event_id });
          return;
        }
        if (posted !== true) return;

        // Audit-trail notice, debounced (never emailed — see notifications.ts
        // on kwento_flash_auto_walled: "informational coordinator-only count
        // shown in the live console... Logged as a notification row for the
        // audit trail"). Best-effort: a notify hiccup must not undo the wall.
        try {
          const flashUrl = routes.dashboard.live(session.event_id);
          const since = new Date(Date.now() - FLASH_WALL_NOTIFY_DEBOUNCE_MS).toISOString();
          const { data: recent, error: recentErr } = await admin
            .from('notifications')
            .select('notification_id')
            .eq('type', 'kwento_flash_auto_walled')
            .eq('related_url', flashUrl)
            .gte('created_at', since)
            .limit(1);
          if (recentErr) {
            // Fallback direction kept: an unreadable debounce still sends —
            // an extra audit-trail row beats a silently missing one.
            logQueryError('kwento flash auto-wall: debounce read', recentErr, {
              event_id: session.event_id,
            });
          }

          if (recentErr || !recent || recent.length === 0) {
            const { data: flashMembers, error: membersErr } = await admin
              .from('event_members')
              .select('user_id')
              .eq('event_id', session.event_id)
              .eq('member_type', 'couple');
            if (membersErr) {
              logQueryError('kwento flash auto-wall: couple members', membersErr, {
                event_id: session.event_id,
              });
            }

            const flashSeen = new Set<string>();
            for (const m of (flashMembers ?? []) as Array<{ user_id?: string }>) {
              const uid = m.user_id;
              if (!uid || flashSeen.has(uid)) continue;
              flashSeen.add(uid);
              await emitNotification({
                userId: uid,
                type: 'kwento_flash_auto_walled',
                title: 'Flash moments are appearing on your Memory lane',
                body: 'Guest Flash captures are being auto-approved and posted to Memory lane — turn this off any time from the live console.',
                relatedUrl: flashUrl,
              });
            }
          }
        } catch {
          // never let the notify undo or block the wall approval above
        }
      } catch {
        // never fail the guest's send
      }
    });
  } else if (voiceDepth === 'story' && state === 'flagged') {
    // Flagged Story: nudge the couple to review (debounced — no per-message spam).
    after(async () => {
      try {
        // Check debounce: skip if we already sent a batch notify in the last 10 min.
        const { data: evt } = await admin
          .from('events')
          .select('last_kwento_notify_at')
          .eq('event_id', session.event_id)
          .maybeSingle();

        const lastNotify = evt?.last_kwento_notify_at
          ? new Date(evt.last_kwento_notify_at as string).getTime()
          : 0;
        if (Date.now() - lastNotify < STORY_NOTIFY_DEBOUNCE_MS) return;

        // Stamp the debounce BEFORE sending to prevent a race between concurrent requests.
        await admin
          .from('events')
          .update({ last_kwento_notify_at: new Date().toISOString() })
          .eq('event_id', session.event_id);

        const { data: members } = await admin
          .from('event_members')
          .select('user_id')
          .eq('event_id', session.event_id)
          .eq('member_type', 'couple');

        const seen = new Set<string>();
        for (const m of (members ?? []) as Array<{ user_id?: string }>) {
          const uid = m.user_id;
          if (!uid || seen.has(uid)) continue;
          seen.add(uid);
          await emitNotification({
            userId: uid,
            type: 'kwento_story_batch',
            title: 'Guest stories are waiting for your review',
            body: 'One or more guest stories need your okay before they can appear.',
            relatedUrl: routes.dashboard.addOns.papic.moderation(session.event_id),
          });
        }
      } catch {
        // never let a notification failure affect the guest's send
      }
    });
  } else if (voiceDepth === 'flash' && state === 'flagged') {
    // Flagged Flash: a held Flash caption is never wall-eligible (the DB CHECK
    // backstops), so without a nudge it would sit in the queue and the couple
    // would never know. This is exactly the kwento_flagged type's intended
    // signal — registered since 2026-06-15 but emitted nowhere until now.
    // Debounced like the Story path so a flurry of flagged Flashes during a
    // live reception can't spam the couple's tray. In-app/push only — never
    // emailed (kwento_flagged is off the email allowlist).
    after(async () => {
      try {
        const { data: evt } = await admin
          .from('events')
          .select('last_kwento_notify_at')
          .eq('event_id', session.event_id)
          .maybeSingle();

        const lastNotify = evt?.last_kwento_notify_at
          ? new Date(evt.last_kwento_notify_at as string).getTime()
          : 0;
        if (Date.now() - lastNotify < STORY_NOTIFY_DEBOUNCE_MS) return;

        // Stamp the debounce BEFORE sending to prevent a race between concurrent requests.
        await admin
          .from('events')
          .update({ last_kwento_notify_at: new Date().toISOString() })
          .eq('event_id', session.event_id);

        const { data: members } = await admin
          .from('event_members')
          .select('user_id')
          .eq('event_id', session.event_id)
          .eq('member_type', 'couple');

        const seen = new Set<string>();
        for (const m of (members ?? []) as Array<{ user_id?: string }>) {
          const uid = m.user_id;
          if (!uid || seen.has(uid)) continue;
          seen.add(uid);
          await emitNotification({
            userId: uid,
            type: 'kwento_flagged',
            title: 'A guest story needs your okay before it appears',
            body: 'One of your guests wrote a caption that our filter held for review. Take a look to approve or hide it.',
            relatedUrl: routes.dashboard.addOns.papic.moderation(session.event_id),
          });
        }
      } catch {
        // never let a notification failure affect the guest's send
      }
    });
  } else if (voiceDepth === 'story' && state === 'clean') {
    // Clean Story: no email — surfaces in the review queue without inbox noise.
    // Batched notification fires only on flagged (above).
  }

  return NextResponse.json({ ok: true, state, messageId });
}
