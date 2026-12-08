import { publicEventPath } from '@/lib/public-event-url';
import { NextResponse, type NextRequest } from 'next/server';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { createAdminClient } from '@/lib/supabase/admin';
import { setGuestSession } from '@/lib/guest-session';
import { resolveRenamedEventSlug } from '@/lib/slug-forwarding';
import { arrivalDestinationFor, personalLinkLandingPath, type ArrivalDestination } from '@/lib/invite-destination';
import { resolveProfile } from '@/lib/event-type-profile';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { recordScan } from '@/lib/scan-trail';
import { readSeatHolder } from '@/lib/guest-one-path.server';
import { PLUS_ONE_WELCOMED_COOKIE, plusOneWelcomeDue } from '@/lib/plus-one-welcome';
import { requestKeyState } from '@/lib/request-key';
import { REQUEST_KEY_COOKIE, forgetRequestKey, rememberRequestKey } from '@/lib/request-key.server';
import { GUEST_SESSION_COOKIE_NAME, readGuestSession } from '@/lib/guest-session';
import {
  REENTRY_PARAM,
  isLinkPreviewFetch,
  passHeldKind,
  passHopMissFault,
  reentryDestinationOf,
  reentryDestinationPath,
  type PassHopMiss,
} from '@/lib/guest-pass-hop';
import { exchangeReentryCode, mintReentryCode, reentryCodeGuest } from '@/lib/guest-reentry.server';
import { recordFault } from '@/lib/telemetry/fault-log';
import { withSchemaRetry } from '@/lib/read-retry';
import { logQueryError } from '@/lib/supabase/error-detect';
import { didNotLoadAnswer } from '@/lib/guest-did-not-load';
import { startAhead } from '@/lib/start-ahead';
import { ServerTimer } from '@/lib/server-timing';

/** One Problems-log row for a personal-link visit that will not land on the
 *  invitation (lib/guest-pass-hop.ts `passHopMissFault` — no token, no code,
 *  no name). A link-preview robot's miss is not a guest's, so it is not one. */
async function recordMiss(request: NextRequest, miss: Omit<PassHopMiss, 'userAgent'>): Promise<void> {
  const userAgent = request.headers.get('user-agent');
  if (isLinkPreviewFetch(userAgent)) return;
  await recordFault(passHopMissFault({ ...miss, userAgent }));
}

// Resolves an `?invite=<token>` link by validating the token, signing the
// guest-session cookie, recording a scan_events row, and redirecting to
// the clean /[slug] URL. Lives as a Route Handler because Next.js only
// permits cookie writes inside Route Handlers + Server Actions.
//
// 🔴 OPEN REDIRECT — FIXED 2026-08-06. `slug` arrives from the QUERY STRING and
// was interpolated straight into the redirect: `new URL('/' + slug, origin)`.
// A slug of `/example.com` produces `//example.com`, which is PROTOCOL-RELATIVE,
// so the browser leaves the site entirely. Reproduced on live prod:
//     /cale-ice/redeem?slug=/example.com&token=x  ->  location: https://example.com/
// It did not even need a valid token — the `!event` branch redirects before the
// token is ever checked. A link that genuinely begins with our own domain, sent
// to people who have been trained by us to tap invitation links without reading
// them, is a phishing primitive. The seat-QR hop already validated its slug;
// this one did not.
//
// THE RULE NOW: the redirect target is NEVER built from caller-supplied text.
// An unsafe slug goes to the site root, and once the event is resolved every
// target is built from `event.slug` — the value the DATABASE returned.
//
// The same guard closes a second, quieter hole: `.ilike('slug', slug)` treats
// `%` and `_` as WILDCARDS, so `?slug=%` matched an arbitrary event. Rejecting
// anything outside [a-z0-9-] removes that too.

/** The face the Event Hub will wear for this guest (`arrivalDestinationFor`, the composition the page and the
 *  landing both ask) — or `null` when it could not be read, which keeps the Save the Date landing. */
async function personalLinkDestination(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
): Promise<ArrivalDestination | null> {
  try {
    const { data: face, error: faceError } = await withSchemaRetry(() =>
      admin
        .from('events')
        .select(
          `event_type, ${EVENT_CLOCK_COLUMNS}`,
        )
        .eq('event_id', eventId)
        .maybeSingle(),
    );
    if (faceError || !face) {
      if (faceError) logQueryError('redeem (destination)', faceError, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    return arrivalDestinationFor({
      profile: await resolveProfile(face.event_type as string),
      eventDate: (face.event_date as string | null) ?? null,
      eventEndDate: (face.event_end_date as string | null) ?? null,
      launchMode: (face.launch_mode as string | null) ?? null,
      manualPhase: (face.manual_phase as string | null) ?? null,
      invitationLaunchDate: (face.std_invitation_launch_date as string | null) ?? null,
      venueTz: eventTimezoneFromCoords(face.venue_latitude as number | null, face.venue_longitude as number | null),
    });
  } catch (err) {
    logQueryError('redeem (destination threw)', err, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
}

/** What a link-preview fetcher gets here: the page in place, and nothing else —
 *  no Set-Cookie, no redirect, nothing it could follow to spend a code. */
function linkPreviewAnswer(): NextResponse {
  return new NextResponse(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Your invitation</title>' +
      '<meta name="robots" content="noindex, nofollow"></head>' +
      '<body><main><p>Open this link on your phone to see your invitation.</p></main></body></html>',
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } },
  );
}

/* 🔌 A READ THAT FAILED IS NOT A LINK THAT IS WRONG (2026-10-11, owner: "make
   sure requests does not cause a crash").

   The three reads below threw their `error` away. supabase-js RESOLVES a failed
   read with `data: null` — the same value as "no row has this code" — so a
   database that took a moment (the small plan: up to 3 s after a quiet gap, a
   ~40 s stall once a day, a schema-cache blip on every deploy with a migration)
   sent the guest to `?invite_error=invalid_token`: "That invite link doesn't
   look right — it may have been replaced". A guest at the door, holding a good
   link, was told to ask the couple for another.

   THE RULE NOW: each read is retried through a blip (`withSchemaRetry`, bounded
   to a few seconds), and one that STILL carries an `error` is answered HERE, in
   place, with the guest boundary's own words (app/[slug]/error.tsx) — never
   `invalid_token`. In place because:
     · the address keeps the link, so "Try again" (and a plain reload) re-runs
       THIS redeem — a redirect to the bare event would drop the token and the
       guest would arrive as a stranger;
     · it reads nothing — the database is the thing that is not answering.
   "No such row" (`error` null, `data` null) keeps its answer below, and is now
   the only thing that answer can mean.

   `tryAgainHref` is built from the VALIDATED slug and percent-encoded values —
   never from the raw query (the open-redirect rule above). The answer itself
   is `didNotLoadAnswer` (lib/guest-did-not-load.ts), shared with the seat QR's
   hop: it sets no cookie and is never cached.
   🛡 app/[slug]/redeem/a-failed-read-is-not-a-dead-link.test.ts */

/** A real slug: lowercase alphanumerics and hyphens. No slashes, no dots, no
 *  backslashes, no colons, no wildcards — none of the characters that let a
 *  path turn into another origin or a LIKE pattern. */
const SAFE_SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

export async function GET(request: NextRequest) {
  // The address this very request can be asked again at — rebuilt from the
  // validated slug and encoded values, so the "didn't load" answer never
  // echoes caller text. `null` while the slug is unsafe (nothing is read then).
  const retry: { href: string | null } = { href: null };
  // ⏱ One timing line per redeem (lib/server-timing.ts): the walk measured the personal link at 2.0–4.5 s and nothing
  // here said where (F7, 2026-12-08).
  const timer = new ServerTimer('slug/redeem');
  try {
    return await redeem(request, retry);
  } catch (err) {
    // A THROW IS A FAILED REQUEST TOO — a fetch that never answered, a cookie
    // that could not be written. A route handler has no error boundary: an
    // uncaught throw here is the browser's own blank "this page isn't working".
    if (!retry.href) throw err;
    logQueryError('redeem (threw)', err, {}, 'graceful_degrade');
    return didNotLoadAnswer(retry.href);
  } finally {
    timer.mark('redeem');
    timer.flush();
  }
}

/** The personal link's key row — read WITH removed rows (lib/request-key.ts). */
const KEY_ROW_COLUMNS =
  'guest_id, event_id, qr_token, first_name, plus_one_of_guest_id, plus_one_name_confirmed_at, entry_source, deleted_at, custom_tags';

async function redeem(request: NextRequest, retry: { href: string | null }): Promise<NextResponse> {
  const url = new URL(request.url);
  const rawSlug = url.searchParams.get('slug') ?? '';
  const token = url.searchParams.get('token') ?? '';

  // Normalise before validating so a stray capital does not send a real guest
  // to the site root — but anything still outside the allowlist is NOT echoed
  // back into a redirect under any circumstances.
  const slug = rawSlug.trim().toLowerCase();
  const slugIsSafe = SAFE_SLUG.test(slug);

  // The fallback target is ALWAYS same-origin and never contains caller text.
  const target = slugIsSafe ? new URL(`/${slug}`, url.origin) : new URL('/', url.origin);

  const reentryCode = url.searchParams.get(REENTRY_PARAM) ?? '';

  if (!slugIsSafe || (!token && !reentryCode)) {
    await recordMiss(request, { rule: 'redeem:missing', steps: ['redeem'], held: 'none', carriedCode: false });
    target.searchParams.set('invite_error', 'missing');
    return NextResponse.redirect(target);
  }

  /* 🤖 A LINK-PREVIEW FETCHER NEVER SPENDS ANYTHING (2026-10-04, the train-g
     audit). A chat app that previews a pasted landing address
     (`/{slug}/invite/enter?k=` → here) used to EXCHANGE the guest's single-use
     re-entry code and take the Set-Cookie — the guest's own tap then found the
     code spent. A personal link redeemed here the same way minted a pass for a
     robot and a false "opened" scan. A fetcher is answered IN PLACE: a 200,
     no redirect, no code spent, no pass written, no database read — the same
     rule as the personal-link branch of `app/[slug]/page.tsx`. */
  if (isLinkPreviewFetch(request.headers.get('user-agent'))) {
    return linkPreviewAnswer();
  }

  {
    const again = new URL(`/${slug}/redeem`, url.origin);
    again.searchParams.set('slug', slug);
    if (token) again.searchParams.set('token', token);
    else again.searchParams.set(REENTRY_PARAM, reentryCode);
    if (url.searchParams.has('to')) again.searchParams.set('to', reentryDestinationOf(url.searchParams.get('to')));
    retry.href = `${again.pathname}${again.search}`;
  }
  const tryAgainHref = retry.href;

  const admin = createAdminClient();

  /* ⚡ THE KEY LEAVES BESIDE THE EVENT (2026-12-08, walk F7: opening a personal link took 2.0–4.5 s — eight round
     trips in single file before the redirect). The key's own row needs nothing from the event's; it is still CHECKED
     against it below (`keyRow.event_id !== event.event_id`), on the same line, with the same answer. Only a link that
     carries a key asks; a re-entry code never does. */
  const keyRowAhead = token
    ? startAhead(
        withSchemaRetry(() => admin.from('guests').select(KEY_ROW_COLUMNS).eq('qr_token', token).maybeSingle()),
      )
    : null;

  const { data: event, error: eventError } = await withSchemaRetry(() =>
    admin.from('events').select('event_id, slug').ilike('slug', slug).maybeSingle(),
  );
  if (eventError) {
    logQueryError('redeem (events)', eventError, { slug }, 'graceful_degrade');
    return didNotLoadAnswer(tryAgainHref);
  }

  if (!event) {
    // 🎟 THE ONE URL THAT IS ACTUALLY PRINTED ON AN INVITATION ENDS UP HERE.
    // A personal QR encodes `/{slug}?invite={token}` (lib/qr.ts), and the page
    // short-circuits every tokened URL straight to this route BEFORE any
    // forwarding runs — so after a rename the retired-address forward, which
    // only ever saw the bare URL, never got the chance to carry the token.
    //
    // What the guest experienced: this branch dropped the token and bounced
    // them to `/{oldSlug}`, which forwarded to the right event — as a COMPLETE
    // STRANGER. No seat, no RSVP, no find-my-table; a private lock screen
    // telling them to "scan your invitation QR", which is exactly what they
    // just did. Every re-scan of a card already in someone's hand reproduced
    // it. That is worse than the 404 this all replaced, because it reads as the
    // couple having shut them out rather than as a broken link.
    //
    // Carry the token to the CURRENT address instead. The bare word is what
    // this route needs, so it resolves the slug rather than a path.
    const movedToSlug = await resolveRenamedEventSlug(admin, slug);
    if (movedToSlug && SAFE_SLUG.test(movedToSlug)) {
      const moved = new URL(`/${movedToSlug}/redeem`, url.origin);
      moved.searchParams.set('slug', movedToSlug);
      if (token) moved.searchParams.set('token', token);
      else moved.searchParams.set(REENTRY_PARAM, reentryCode);
      if (url.searchParams.has('to')) moved.searchParams.set('to', reentryDestinationOf(url.searchParams.get('to')));
      return NextResponse.redirect(moved);
    }
    return NextResponse.redirect(target);
  }

  /* 🔁 A RE-ENTRY CODE (`?k=`, lib/guest-reentry.server.ts) — the SAME guest,
     carried into ANOTHER cookie jar once: a chat app's own "Open in Safari"
     from the landing (`to=landing`), or the iPhone home-screen tile, which
     keeps its own cookies (`to=hub`, the tile's start address).
     ⚠ Unlike a personal link, a code is SPENT, so it is asked of the phone
     first: a jar that already holds a pass for THIS event (the tile's second
     launch, a reload) goes on with no code spent and nothing logged. Only a
     phone with no pass here spends it; a refused code goes where the guest
     would have gone without it — the Event Hub — and is logged. */
  if (!token && reentryCode) {
    const to = reentryDestinationOf(url.searchParams.get('to'));
    const destination = new URL(reentryDestinationPath(event.slug, to), url.origin);
    const steps = ['reentry', to === 'landing' ? 'enter' : to];
    const held = await readGuestSession();
    if (held && held.event_id === event.event_id) {
      // …but only if it is THIS code's guest (or a code long gone): a phone
      // holding ANOTHER guest's pass for this event — the host's own phone —
      // is re-keyed by the code, exactly as a personal link re-keys it.
      const owner = await reentryCodeGuest({ code: reentryCode, eventId: event.event_id });
      if (owner === null || owner === held.guest_id) return NextResponse.redirect(destination);
    }
    const spent = await exchangeReentryCode({ code: reentryCode, eventId: event.event_id });
    if (!spent.ok) {
      await recordMiss(request, {
        rule: 'reentry:refused',
        steps,
        held: passHeldKind({
          cookiePresent: Boolean(request.cookies.get(GUEST_SESSION_COOKIE_NAME)?.value),
          pass: held,
          eventId: event.event_id,
        }),
        carriedCode: true,
        reason: spent.reason,
      });
      return NextResponse.redirect(new URL(`${publicEventPath(event.slug)}`, url.origin));
    }
    await setGuestSession({ guest_id: spent.guestId, event_id: spent.eventId, qr_token: spent.qrToken });
    return NextResponse.redirect(destination);
  }

  // Read WITH removed rows: a Declined or Linked request's key still answers
  // (lib/request-key.ts). Every other removed row stays `invalid_token` below.
  const { data: keyRow, error: keyRowError } = await (keyRowAhead ??
    withSchemaRetry(() => admin.from('guests').select(KEY_ROW_COLUMNS).eq('qr_token', token).maybeSingle()));
  // Could not READ the code ≠ no such code. Answered before `invalid_token`.
  if (keyRowError) {
    logQueryError('redeem (guests by code)', keyRowError, { event_id: event.event_id }, 'graceful_degrade');
    return didNotLoadAnswer(tryAgainHref);
  }

  if (!keyRow || keyRow.event_id !== event.event_id) {
    await recordMiss(request, { rule: 'redeem:unknown-token', steps: ['link', 'redeem'], held: 'none', carriedCode: false });
    target.searchParams.set('invite_error', 'invalid_token');
    return NextResponse.redirect(target);
  }

  /* 🔓 A REQUESTER'S KEY (owner 2026-09-29, "A REQUESTER GETS THEIR QR AT ONCE;
     IT UNLOCKS ONLY WHEN THE COUPLE ACCEPTS"; prototype frames C · D · E).
     Pending or declined → NO guest session: the key is remembered as a REQUEST
     (its own cookie, which no guest page reads) and they see their request
     screen — "Waiting for the couple to confirm you", or "Sorry, your request
     was not approved." Accepted → the same key opens their invitation below;
     Linked → it opens the guest they were joined to. Asked LIVE, every time. */
  const keyState = requestKeyState(keyRow);
  if (keyState.kind === 'pending' || keyState.kind === 'declined') {
    await rememberRequestKey(keyRow.qr_token as string);
    return NextResponse.redirect(new URL(`${publicEventPath(event.slug)}/request`, url.origin));
  }
  if (keyState.kind === 'none') {
    target.searchParams.set('invite_error', 'invalid_token');
    return NextResponse.redirect(target);
  }
  let guest = keyRow;
  if (keyState.kind === 'linked') {
    const { data: joined, error: joinedError } = await withSchemaRetry(() =>
      admin
        .from('guests')
        .select(KEY_ROW_COLUMNS)
        .eq('guest_id', keyState.into)
        .eq('event_id', event.event_id)
        .is('deleted_at', null)
        .maybeSingle(),
    );
    if (joinedError) {
      logQueryError('redeem (linked guest)', joinedError, { event_id: event.event_id }, 'graceful_degrade');
      return didNotLoadAnswer(tryAgainHref);
    }
    if (!joined) {
      target.searchParams.set('invite_error', 'invalid_token');
      return NextResponse.redirect(target);
    }
    guest = joined;
  }
  // "You're in!" (frame D) — only for the browser that sent the request, or a
  // Linked key (which only a requester ever held).
  const wasRequest =
    keyState.kind === 'linked' || request.cookies.get(REQUEST_KEY_COOKIE)?.value === keyRow.qr_token;

  /* ⚡ THE PASS, THE SCAN AND THE LANDING LEAVE TOGETHER (2026-12-08, walk F7). The pass is a cookie (its book takes
     this event's slug from the row just read — `setGuestSession`'s `known`), the scan is its own row, and the landing's
     face and code need only the guest. They were asked one after another. Now: the pass and the scan as before, on
     every path from here — and the landing's two, only where the landing is CERTAIN: not a requester's first opening
     ("You're in!") and not a plus-one (whose name or welcome may come first, below). Everything is still awaited
     before the redirect, so the landing page reads the scan and the code it always read. */
  const passWritten = setGuestSession(
    {
      guest_id: guest.guest_id,
      event_id: guest.event_id,
      qr_token: guest.qr_token,
    },
    { slug: event.slug },
  );

  // Record the scan. Best-effort; failures don't block the redirect — and a
  // guest who set `scan_tracking_opt_out` gets no row at all (lib/scan-trail.ts,
  // the one door that writes this table).
  const scanRecorded = recordScan(admin, {
    eventId: guest.event_id,
    guestId: guest.guest_id,
    entry: 'invite_link',
    userAgent: request.headers.get('user-agent'),
    forwardedFor: request.headers.get('x-forwarded-for'),
  });

  const landingIsCertain = !wasRequest && guest.plus_one_of_guest_id === null;
  const destinationAhead = landingIsCertain ? startAhead(personalLinkDestination(admin, event.event_id)) : null;
  const landingCodeAhead = landingIsCertain
    ? startAhead(mintReentryCode({ eventId: guest.event_id, guestId: guest.guest_id, purpose: 'landing' }))
    : null;
  await passWritten;
  await scanRecorded;

  // TBA +1 onboarding gate: a +1 row with a placeholder first_name routes to
  // the name-capture screen before they see the personal invitation site.
  const isTbaPlusOne =
    guest.plus_one_of_guest_id !== null &&
    (!guest.first_name ||
      guest.first_name === 'TBA' ||
      guest.first_name.toLowerCase() === 'tba');

  if (wasRequest) {
    await forgetRequestKey();
    return NextResponse.redirect(new URL(`${publicEventPath(event.slug)}/invite/enter?in=1`, url.origin));
  }

  if (isTbaPlusOne && !guest.plus_one_name_confirmed_at) {
    // event.slug, not the query value — the database's own spelling.
    return NextResponse.redirect(new URL(`${publicEventPath(event.slug)}/welcome`, url.origin));
  }

  // 👋 A NAMED plus-one opening THEIR OWN link (owner 2026-09-29, prototype
  // frame F): the short welcome first — "Welcome, Ben", what Maria already
  // filled marked "from Maria", only what is missing asked, one "Save to my
  // account", and "Not now — just show my pass". Once per browser
  // (`PLUS_ONE_WELCOMED_COOKIE`, set by either button), and never for a seat
  // already kept in an account. Never the full reply — a plus-one is asked the
  // minimum (lib/plus-one-welcome.ts).
  if (
    guest.plus_one_of_guest_id !== null &&
    plusOneWelcomeDue({
      guestId: guest.guest_id,
      welcomedCookie: request.cookies.get(PLUS_ONE_WELCOMED_COOKIE)?.value,
      seatHeld: (await readSeatHolder(guest.event_id, guest.guest_id)) !== null,
    })
  ) {
    return NextResponse.redirect(new URL(`${publicEventPath(event.slug)}/welcome`, url.origin));
  }

  /* 🚪 THE PERSONAL LINK OPENS THE GUEST'S OWN LANDING PAGE (owner 2026-09-30,
     DECISION_LOG row of that name): the couple's message, "Reply to the
     invitation" until they reply, their Digital ticket, their guests, how to
     use it, and "Open the invitation". Built from `event.slug` — the
     database's own spelling, never the query's. */
  /* 🔁 …carrying a short-lived landing code (`?k=`), so the landing's OWN
     address re-enters this guest once in another browser — a chat app's
     "Open in Safari" opens the address bar, which never held the token. A code
     that cannot be minted leaves the address bare (the behaviour before). */
  /* 💌 …AND SINCE 2026-10-19 THAT LANDING IS THE INVITATION ITSELF (owner, 21:40, on the pre-reply welcome:
     "why am i at rsvp. we should be at the invitation page and not here"): `/{slug}`, whose own Reply button leads
     to the reply page — while the Event Hub is still the Save the Date (N05) the Save the Date landing stays, and
     asks nothing. Decided by `personalLinkLandingPath` (lib/invite-destination.ts) from the SAME face the page
     will wear (`arrivalDestinationFor`); a read that fails keeps the landing, the answer before this row. */
  const landing = new URL(
    personalLinkLandingPath(event.slug, await (destinationAhead ?? personalLinkDestination(admin, event.event_id))),
    url.origin,
  );
  const landingCode = await (landingCodeAhead ??
    mintReentryCode({ eventId: guest.event_id, guestId: guest.guest_id, purpose: 'landing' }));
  if (landingCode) landing.searchParams.set(REENTRY_PARAM, landingCode);
  return NextResponse.redirect(landing);
}
