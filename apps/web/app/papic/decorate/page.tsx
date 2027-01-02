import { papicOwnerTag } from '@/lib/papic-upload/owner-tag.server';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { DoorShell } from '@/app/_components/door/door-shell';
import { ActionButton } from '@/components/action-button';
import { readGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';
import { guestGateWords } from '@/lib/papic-guest-gate-words';
import { eventPapicGuestAccess } from '@/lib/papic-guest';
import { eventKwentoEnabled } from '@/lib/kwento-access';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { KwentoDecorator } from './_components/kwento-decorator';

// Papic · Kwento Decorator (owner 2026-07-08 "this is ideally kwento"). The
// session-backed decoration surface: a guest who redeemed their invite carries
// the setnayan_guest_session cookie; they pick a photo, layer stickers/text/a
// filter on it (client-side, ₱0), and it saves to the couple's gallery through
// the same /api/papic/guest-capture pipeline every guest photo uses (R2 + NSFW
// screen + quota + wall + Drive). Admin client — public surface, no RLS session.

export const dynamic = 'force-dynamic';

export default async function PapicDecoratePage() {
  const session = await readGuestSession();
  if (!session) {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Photo decorating
          </>
        }
        title="Open your invitation first."
        sub="Scan your personal QR or open your invite link, then come back here to decorate a photo for the host."
      >
        {/* 🧭 No back here (lib/page-home.ts, owner 2026-10-28): a guest page goes back to ITS event's hub,
            never the marketing front page — and with no session this screen knows no event. */}
      </DoorShell>
    );
  }

  // 🚪 THE WAY BACK (2026-09-30): the guest came from their own photos page
  // through the session bridge; the session names their token, exactly as
  // /papic/guest links it.
  const myPhotosHref = `/papic/me/${encodeURIComponent(session.qr_token)}`;
  const admin = createAdminClient();
  /* 🔴 "OFF" AND "WE COULD NOT TELL" ARE DIFFERENT SENTENCES, and only one of
     them is about the host. This asked a boolean that fails closed on a read
     error, then printed the failure as a decision somebody had made. Measured
     2026-08-25: the guest-camera pool applies on ALL FIVE production events, so
     the refusal below is unreachable through the gate today — which means every
     time it HAS rendered, it was the read failing, and it named the wrong
     culprit. The gate still fails closed; only the wording knows the difference. */
  const access = await eventPapicGuestAccess(admin, session.event_id);
  if (access !== 'on') {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Photo decorating
          </>
        }
        title={access === 'unknown' ? 'We couldn’t check just now.' : 'Not on yet.'}
        sub={
          access === 'unknown'
            ? 'Something on our side didn’t answer, so we can’t open the decorator yet. Give it a moment and try again — nothing is wrong with your invitation.'
            : 'Guest cameras aren’t on for this event yet, so there’s nothing to decorate. Enjoy the event!'
        }
      >
        <ActionButton tone="neutral" icon={<ArrowLeft aria-hidden strokeWidth={1.75} />} label="Back to my photos" href={myPhotosHref} />
      </DoorShell>
    );
  }

  const [{ data: ev, error: evErr }, canKwento] = await Promise.all([
    admin
      .from('events')
      .select(`display_name, role_palette, ${GUEST_CAPTURE_GATE_COLUMNS}`)
      .eq('event_id', session.event_id)
      .maybeSingle(),
    // Kwento (the caption step) is a paid unlock — mirror the server gate so the
    // caption composer only appears when POST /api/papic/kwento would accept it.
    eventKwentoEnabled(admin, session.event_id),
  ]);
  if (evErr) console.error('[supabase-error] app/papic/decorate/page.tsx · from:events.select', evErr);
  const eventName = (ev?.display_name as string | null) || 'the event';

  /* 🚪 ASKED BEFORE ANY WORK IS DONE (guest walk after the event, 27 Dec 2026): a decorated photo is sent as a shot taken now,
     and the camera's gate refuses it once the cameras are closed. The same gate, the camera page's own words. A read that
     failed is not "closed": the gate opens on missing facts, the decorator asks again, and the send judges. */
  const gate = guestCaptureGate({
    earlyAllowed: ev?.papic_guest_capture_early,
    eventDate: ev?.event_date,
    eventDatePrecision: ev?.event_date_precision,
    eventEndDate: ev?.event_end_date,
    dateMode: ev?.date_mode,
    dateMonths: ev?.date_months,
    windowStart: ev?.papic_window_start,
    windowEnd: ev?.papic_window_end,
  });
  if (gate.state !== 'open') {
    const words = guestGateWords(gate.state, gate.eventDay, eventName, gate.opensDay);
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Photo decorating
          </>
        }
        title={words.title}
        sub={words.sub}
      >
        <ActionButton tone="neutral" icon={<ArrowLeft aria-hidden strokeWidth={1.75} />} label="Back to my photos" href={myPhotosHref} />
      </DoorShell>
    );
  }

  // The couple's mood-board colours → offered as text swatches in the decorator
  // (reception dominant/supporting/accent + bride + groom, deduped, capped).
  const palette = sanitizeRolePalette((ev as { role_palette?: unknown } | null)?.role_palette ?? {});
  const themeColors = Array.from(
    new Set([...(palette.reception ?? []), ...(palette.bride ?? []), ...(palette.groom ?? [])]),
  ).slice(0, 6);

  return (
    <KwentoDecorator
      eventId={session.event_id}
      uploadOwner={papicOwnerTag('guest', session.guest_id, session.event_id)}
      eventName={eventName}
      canKwento={canKwento}
      themeColors={themeColors}
      myPhotosHref={myPhotosHref}
    />
  );
}
