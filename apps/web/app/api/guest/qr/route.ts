import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderInvitationQrPng } from '@/lib/qr';
import { QR_LOOK_COLUMNS, resolveEventQrLook } from '@/lib/qr-look.server';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * GET /api/guest/qr — hands the signed-in guest their OWN invitation QR as a
 * PNG they can keep.
 *
 * WHY THIS EXISTS: all three guest QR surfaces draw the code as an inline SVG,
 * which a long-press cannot save, and the invitation QR card has been telling
 * guests "Save this to your phone." with no way on the page to do it. A
 * screenshot was the only answer. This is the missing file.
 *
 * ── AUTHENTICATION: THE COOKIE, AND NOTHING IN THE URL ──────────────────────
 * The caller is identified purely by their signed `setnayan_guest_session`
 * cookie. There is deliberately NO guestId, no token and no slug in the path:
 *
 *   - Nothing to enumerate. A route keyed on an id invites someone to try
 *     other ids and makes the authorization check the only thing standing
 *     between them and a stranger's sign-in code; with no id there is no other
 *     answer this route can give.
 *   - Nothing to leak. The qr_token IS a credential — it signs its holder in.
 *     Put it in a path and it lands in browser history, the Referer of the next
 *     hop, and every access log in between. The cookie is httpOnly and already
 *     carries it.
 *
 * This mirrors app/[slug]/rotate-qr-actions.ts, which authenticates the same
 * actor the same way.
 *
 * ── 🚨 WHY THERE IS NO POSSESSION CHECK HERE — READ BEFORE ADDING ONE ───────
 * The first cut of this route required the session's embedded qr_token to equal
 * the row's CURRENT qr_token, reasoning that a session minted from a rotated
 * (possibly leaked) code must not fetch the replacement. That shipped, and it
 * was wrong in a way that only shows up from the guest's chair:
 *
 *   A host presses "Re-issue" on /dashboard/[eventId]/invitation. The guest's
 *   60-day cookie is untouched. The guest opens their invitation and the PAGE
 *   loads their row by guest_id alone (app/[slug]/_lib/loaders.ts) and renders
 *   the NEW code, with the NEW url in plain text underneath. They press Save
 *   and are told "This code has been replaced. Open your current invitation
 *   link." — while looking at it.
 *
 * 🔑 THE CHECK PROTECTED NOTHING. The page had already handed that same session
 * the new QR and the new url; a stricter rule on the download could not put
 * that back. It only refused the honest guest — the one the host had just
 * re-issued a code FOR.
 *
 * 🔑 AND REVOCATION IS NOT THIS ROUTE'S JOB. Whether a session survives a
 * rotation is decided in ONE place — readGuestSession(), behind
 * GUEST_SESSION_TOKEN_CHECK, a chokepoint deliberately covering all of its
 * consumers so none can be missed. Re-implementing a private, always-on version
 * of that policy in one endpoint made this route disagree with every other
 * surface, including the page rendering the very image it refuses.
 * ⚖ When that flag is turned on, the page and this route stop honouring a
 * rotated session TOGETHER, which is the behaviour anyone would expect.
 *
 * ⛔ So: do not reintroduce a token comparison here. Change readGuestSession()
 * or the flag instead — and if the page should stop showing the new code to an
 * old session, that is a change to the PAGE, not to the download button.
 *
 * ── NOT GATED ON A PURCHASE, ON PURPOSE ─────────────────────────────────────
 * This serves the plain ink-on-cream code the guest is ALREADY being shown for
 * free. Saving a picture of what is on your own screen is not a feature to
 * sell. The paid CUSTOM_QR_GUEST upgrade is a different file — the
 * palette-tinted branded PNG at /api/website/qr/guest/[guestId] — and is
 * untouched.
 */
/** What the caller is allowed to have. `deny` carries what to say and the code. */
export type GuestQrVerdict =
  | { allow: true }
  | { allow: false; status: 401 | 503; message: string };

export type GuestQrSession = { guest_id: string; event_id: string; qr_token: string };
export type GuestQrRow = { event_id: string; qr_token: string } | null;

/**
 * THE WHOLE GATE, as a pure function — extracted so every refusal can be
 * exercised by a test rather than asserted about by a grep. The route below is
 * the IO around it and makes no access decision of its own.
 *
 * `readFailed` is separate from a null row on purpose: see the 503 branch.
 */
export function decideGuestQrAccess(
  session: GuestQrSession | null,
  guest: GuestQrRow,
  readFailed: boolean,
): GuestQrVerdict {
  if (!session) {
    return { allow: false, status: 401, message: 'Open your invitation link first.' };
  }
  // A read that FAILED is not a guest who is missing. Answering 401 here would
  // tell a guest holding a perfectly good code that they are signed out, and
  // send them hunting for a replacement link they do not need.
  if (readFailed) {
    return { allow: false, status: 503, message: 'Could not reach your invitation. Try again.' };
  }
  // No row means the seat is gone (deleted guest), so there is nothing of
  // theirs to hand back. The event check is a consistency assertion, not a
  // policy: a cookie naming a different event than the row is a session that
  // could only come from tampering or a bug.
  //
  // ⛔ There is deliberately NO `guest.qr_token !== session.qr_token` here.
  // See the header: it refused the honest guest whose host had just re-issued
  // their code, while the page beside it showed them that very code.
  if (!guest || guest.event_id !== session.event_id) {
    return {
      allow: false,
      status: 401,
      message: 'Open your invitation link first.',
    };
  }
  return { allow: true };
}

/**
 * The event this code belongs to, with the look columns. The look columns join this read for ONE reason: the file the
 * guest saves must carry the event's mark (Setnayan's for a free event, the couple's own for Event Pro — lib/qr-look.ts),
 * and for most of them that saved picture IS the invitation (owner decision #19, 2026-09-16). Taken from the CANONICAL
 * list, not hand-typed — a hand-typed near-copy that silently drops a column is the trap `pnpm lint:dup-rule` exists to
 * catch, and it caught exactly that here.
 */
async function readQrEvent(admin: ReturnType<typeof createAdminClient>, eventId: string) {
  const { data, error } = await admin
    .from('events')
    .select(`event_id, slug, ${QR_LOOK_COLUMNS}`)
    .eq('event_id', eventId)
    .maybeSingle();
  return { data, error };
}

/** The signed-in guest's own row (by the session's id alone; see the header for why there is no token check). */
async function readQrGuest(admin: ReturnType<typeof createAdminClient>, session: { guest_id: string }) {
  const { data, error } = await admin
    .from('guests')
    .select('guest_id, event_id, qr_token, first_name, display_name')
    .eq('guest_id', session.guest_id)
    .is('deleted_at', null)
    .maybeSingle();
  return { data, error };
}

export async function GET(req: Request) {
  // 🔑 A4-B11: `?event=` lets a signed-in account that holds the seat save its own code (its own seat only). Loaded
  // here, not at the top, so this file's pure `decideGuestQrAccess` stays importable outside a server (its tests).
  const { readGuestSessionForPassRoute } = await import('@/lib/guest-one-path.server');
  const session = await readGuestSessionForPassRoute(new URL(req.url).searchParams.get('event'));

  const admin = createAdminClient();

  // ⚡ The event read STARTS beside the guest read (day-of hardening, 13 Dec 2026): the session already names the event,
  // and `decideGuestQrAccess` refuses any row whose event is not the session's, so nothing from it is used before the
  // gate says yes. One round trip fewer on every save, at the door where signal is thinnest.
  const [{ data: guest, error: guestErr }, eventRead] = session
    ? await Promise.all([readQrGuest(admin, session), readQrEvent(admin, session.event_id)])
    : [{ data: null, error: null }, null];

  const verdict = decideGuestQrAccess(session, guest, Boolean(guestErr));
  if (!verdict.allow) {
    return new NextResponse(verdict.message, { status: verdict.status });
  }
  // Narrowing only — decideGuestQrAccess already refused every null.
  if (!guest) {
    return new NextResponse('Open your invitation link first.', { status: 401 });
  }

  // A FAILED READ IS NOT A MISSING EVENT — the same distinction the guests read
  // above already makes, and this line did not. Supabase resolves with
  // `{ data: null, error }` rather than throwing, so discarding `error` turned a
  // transient database blip into "Event not found." for a guest whose event is
  // perfectly fine — a permanent-sounding refusal for a temporary condition.
  // (Read above, beside the guest; the gate has now said the event is this guest's own.)
  const { data: event, error: eventErr } = eventRead ?? { data: null, error: null };
  if (eventErr) {
    return new NextResponse('Could not reach your invitation. Try again.', { status: 503 });
  }
  if (!event?.slug) {
    return new NextResponse('Event not found.', { status: 404 });
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';
  // The owner's address and the event's look — free (Setnayan mark) or Event Pro (the couple's) — do not depend on
  // each other, so they are asked together.
  const [ownerSlug, look] = await Promise.all([
    resolveEventOwnerSlug(admin, event.event_id),
    resolveEventQrLook(admin, event.event_id, event),
  ]);

  // A badge that cannot be drawn must not cost the guest their code — the
  // renderer falls back to the plain QR — but it must not be invisible either,
  // and a log line alone is not enough: the header says which picture this is.
  let markError: unknown = null;
  const png = await renderInvitationQrPng({
    appUrl,
    slug: event.slug,
    qrToken: guest.qr_token,
    ownerSlug,
    look,
    onMonogramError: (err) => {
      markError = err;
      logQueryError('GuestQrPng.look', err, { eventId: event.event_id }, 'graceful_degrade');
    },
  });

  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'X-Setnayan-Monogram': markError ? 'fallback' : 'composited',
      // The `download` attribute on the link handles the save in every browser
      // that honours it; this is what makes the file save anyway in the ones
      // that don't, and gives it a name instead of "qr".
      'Content-Disposition': `attachment; filename="${guestQrFileName(guest.first_name, guest.display_name)}"`,
      // A QR encoding a sign-in credential must not sit in a shared cache, and
      // must not survive a rotation in a private one either.
      'Cache-Control': 'private, no-store',
    },
  });
}

/**
 * A filename the guest will recognise in their downloads folder six weeks
 * later. Falls back to a generic name rather than risking a header-breaking or
 * empty one — a saved file called "-.png" is worse than "my-invitation-qr.png".
 *
 * 🔒 THIS VALUE IS INTERPOLATED INTO A RESPONSE HEADER. A name is guest-supplied
 * data, so it is reduced to [a-z0-9-] — not escaped, reduced. A quote would end
 * the filename early and a CR/LF would start a header of the attacker's
 * choosing; neither character can survive this. Tested, not assumed.
 */
export function guestQrFileName(firstName: string | null, displayName: string | null): string {
  const slugified = (firstName ?? displayName ?? '')
    .normalize('NFKD')
    // eslint-disable-next-line no-control-regex
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return slugified ? `${slugified}-invitation-qr.png` : 'my-invitation-qr.png';
}
