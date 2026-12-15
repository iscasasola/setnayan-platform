/**
 * silent-absence.test.ts — a read that FAILED must never be rendered as a thing
 * that ISN'T THERE.
 *
 * This is the same disease `door-truth.test.ts` guards one layer up, found
 * again deeper in the same file. `const { data } = await …` throws the error
 * away, and supabase-js returns `data: null` (or `[]`) on failure — the exact
 * value that means "nothing here". Every caller downstream then renders
 * absence, confidently, with nothing on screen suggesting anything went wrong.
 *
 * THE THREE PLACES IT MATTERED, and why each got the answer it did:
 *
 * 1. `loadWidgets` — THROW. `widgetShouldRender(null)` is false, so a missing
 *    row does not hide one section: with no rows at all, the hero, the
 *    greeting, the guest's own QR card and the RSVP gate ALL go false together
 *    and the invitation renders nearly blank. And that state is unreachable any
 *    other way — every event in production has exactly 16 widget rows, seeded
 *    at creation — so an empty list can only mean the read failed. A guest
 *    seeing it concludes the couple never filled their invitation in.
 *
 * 2. The face-enrolment probe — FAIL TOWARD SILENCE. A discarded error made a
 *    failed read look like "never enrolled", so the page asked a guest who had
 *    already given their face scan to give it again. Of the two ways to be
 *    wrong about biometric consent, re-asking is worse: it is a fresh
 *    collection prompt aimed at someone who already decided.
 *
 * 3. The 3D venue page — notFound(). `public_venue_scene` returns
 *    `{"published": false}` with NO error when no event matches the slug, so a
 *    mistyped address was told a specific couple had not posted their seating
 *    plan — for a couple who does not exist.
 *
 * 🔑 THE ANSWER IS NOT ALWAYS "THROW". It depends on what the false value
 * causes. Two reads in this same file deliberately keep their soft failure and
 * are asserted below so a later sweep does not "fix" them into page-breaking
 * throws.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// `new URL(...).pathname` percent-encodes the brackets in `[slug]`.
const HERE = dirname(fileURLToPath(import.meta.url));
const LOADERS = readFileSync(join(HERE, 'loaders.ts'), 'utf8');
// The booked-supplier read moved OUT of loaders.ts on 2026-08-27 — three
// surfaces need it and this module's own header forbids cross-route imports —
// so its soft failure is now asserted where it lives.
const BOOKED_SUPPLIER = readFileSync(
  join(HERE, '..', '..', '..', 'lib', 'booked-supplier.ts'),
  'utf8',
);
const VENUE = readFileSync(join(HERE, '..', 'venue', 'page.tsx'), 'utf8');

function loaderSource(name: string): string {
  const start = LOADERS.indexOf(`export const ${name} = cache(`);
  assert.notEqual(start, -1, `${name} is gone or renamed — update this test.`);
  const next = LOADERS.indexOf('\nexport const ', start + 10);
  return LOADERS.slice(start, next === -1 ? undefined : next);
}

test('loadWidgets refuses to render a failed read as an empty invitation', () => {
  const src = loaderSource('loadWidgets');
  assert.match(
    src,
    /const \{ data: widgetsRaw, error \} = await/,
    'The error is discarded again — and an empty widget list is not a thinner ' +
      'page, it is a blank one.',
  );
  const handled = src.indexOf('if (error)');
  const usesData = src.indexOf('widgetsRaw ?? []');
  assert.ok(handled !== -1 && handled < usesData, 'The error must be handled BEFORE the empty-array fallback.');
  assert.match(src, /throw new Error/, 'It must throw — app/[slug]/error.tsx is what the guest should get.');
});

test('the face-enrolment prompt fails toward silence, never toward asking again', () => {
  const src = loaderSource('loadGuestContext');
  assert.match(
    src,
    // 2026-12-13: a guest may hold two live selfies (an early and an event-day one), so the probe reads every live
    // row (`liveRows`) and derives `liveEnrollment` from it — the error is still kept and still means silence.
    /const \{ data: liveRows, error: enrollError \} = await[\s\S]*?const liveSlots = enrollError\s*\?\s*null/,
    'The enrolment probe discards its error again.',
  );
  assert.match(
    src,
    // 2026-09-29: the non-error arm now also honours the guest's own "Want to
    // be tagged?" answer (lib/face-tagging-wish.ts) — the error arm is what
    // this pins, and it is unchanged: a failed read is silence.
    /needsFaceEnroll = enrollError\s*\?\s*false\s*:\s*dayOfFaceCatchShows\(\{[\s\S]*?enrolled: Boolean\(liveEnrollment\)/,
    'A failed read must NOT produce a prompt. Re-asking for a face scan someone ' +
      'already gave is a fresh biometric collection aimed at a person who has ' +
      'already decided — worse than missing the prompt on one render.',
  );
});

test('the 3D venue page checks the event exists before blaming its couple', () => {
  assert.match(
    VENUE,
    /if \(!paletteRow\.data\) notFound\(\)/,
    'Without this, a mistyped address is told a specific couple has not posted ' +
      'their seating plan — for a couple who does not exist. The RPC answers ' +
      '{"published": false} with no error for an unknown slug, so the plate ' +
      'cannot tell the two apart on its own.',
  );
  assert.match(
    VENUE,
    /if \(paletteRow\.error\) \{[\s\S]*?throw new Error/,
    'A failed read is not a missing event — the same rule as the rest of the site.',
  );
  // Three causes used to share one plate; the two survivors must stay separate,
  // because one says "come back later" and the other says "try again now".
  assert.ok(
    VENUE.indexOf('if (error || !scene) {') !== -1 && VENUE.indexOf('if (!scene.published) {') !== -1,
    'The broken-read and not-yet-published states have been merged back into ' +
      'one message. They ask different things of the reader.',
  );
  assert.ok(
    !VENUE.includes('The couple&rsquo;s') && !VENUE.includes('Back to the wedding'),
    'The copy hardcodes "the couple" / "the wedding" again — this route also ' +
      'serves birthdays, debuts and christenings.',
  );
  // 2026-10-12: the check above passed while every wedding guest still READ
  // "← Back to the wedding" — the source said `Back to the {noun}` and the noun
  // resolved to "wedding" at render. So the claim is pinned on what renders:
  // the same words as the sibling guest pages (`/everyone`, `/find-seat`).
  assert.ok(
    VENUE.includes('← Back to the invitation') && !/Back to the \{/.test(VENUE),
    'The way back from the 3D room no longer reads "Back to the invitation" like ' +
      'its sibling guest pages, or it is built from a noun that can render "wedding".',
  );
});

// ── the deliberate soft failures, pinned so a sweep does not "fix" them ──────

test('the seat lookup keeps its graceful degrade', () => {
  const src = loaderSource('loadGuestContext');
  assert.match(
    src,
    /\/\/ Graceful degrade — seating tables may not exist yet on all installs\./,
    'The seat probe is wrapped in a try/catch on purpose: "Not yet assigned" is ' +
      'a NORMAL state on most events (the chart is made late) and the fallback ' +
      'is neutral, not an accusation. Throwing here would break the whole ' +
      'invitation for a state that is usually simply true.',
  );
});

test('the vendor doorway keeps its soft failure', () => {
  const src = BOOKED_SUPPLIER;
  assert.match(
    src,
    /export const loadVendorBooking = cache\(/,
    'loadVendorBooking is gone or renamed — update this test rather than deleting it.',
  );
  assert.match(
    src,
    /return null;/,
    'The vendor doorway is an EXTRA affordance on a page whose main audience is ' +
      'guests. A failed read hides a doorway from one supplier; a throw would ' +
      'blank the invitation for every guest at the wedding because a vendor ' +
      'table hiccuped. Wrong, but the cheaper wrong — left deliberately.',
  );
});

// ── every guest sub-route must find the event the same way ──────────────────

test('no guest sub-route matches the slug more strictly than the invitation itself', () => {
  // `loadEventShell` uses `.ilike`, so `/Cale-Ice` opens. Two sub-routes used
  // `.eq`, so the SAME capital letter that worked on the invitation made
  // `/Cale-Ice/invite` say "invalid link" and `/Cale-Ice/venue` a dead end.
  //
  // `invite` is where the menu's "Join" tab sends a visitor with no invitation
  // — the one door offered to a relative who wants to add themselves. A
  // forwarded link with a capital in it closed that door and told them the link
  // was bad.
  const routes = readdirSync(join(HERE, '..'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => join(HERE, '..', d.name, 'page.tsx'))
    .filter((f) => existsSync(f));

  const strict: string[] = [];
  for (const file of routes) {
    const src = readFileSync(file, 'utf8');
    if (/\.eq\('slug',/.test(src)) strict.push(file.split('/').slice(-2).join('/'));
  }
  assert.deepEqual(
    strict,
    [],
    `These guest routes match the slug case-SENSITIVELY while the invitation ` +
      `itself does not, so the same link works on one and fails on the other: ` +
      `${strict.join(', ')}. Use .ilike.`,
  );
});


test('a slug that matches no event 404s, on every sub-route that answers for one', () => {
  // FOUND BY WALKING THE LIVE SITE, not by any test — `/nonexistent/invite`
  // answered HTTP **200** with "your link may be stale, ask for a fresh one".
  // Someone who mistyped an address would go back to whoever sent it and ask
  // them to re-send a link that was never broken. It is also a soft-404: an
  // indexable 200 on every junk `/anything/invite` URL, the same bug 04c03063d
  // fixed at the route root.
  //
  // The plate is still right for its REAL case — the event exists and its join
  // token is missing, revoked or expired.
  const INVITE = readFileSync(join(HERE, '..', 'invite', 'page.tsx'), 'utf8');
  const missingEvent = INVITE.indexOf('if (!event) {');
  assert.notEqual(missingEvent, -1, 'the missing-event branch is gone');
  const branch = INVITE.slice(missingEvent, missingEvent + 2000);
  // 🔗 Since the address move (owner 2026-11-15) a word no event has may be a SHOP: the branch hands it to the shop's
  // invite (`/{shop}/invite`), which 404s itself when there is no live shop — so a junk word is still a 404.
  const VENDOR_INVITE = readFileSync(join(HERE, '..', '..', 'vendor-invite', '[slug]', 'page.tsx'), 'utf8');
  assert.ok(
    /notFound\(\);/.test(branch) ||
      (/<VendorInvitePage\b/.test(branch) && /if \(!vendor \|\| !isShopLive\(vendor\)\) notFound\(\);/.test(VENDOR_INVITE)),
    'A slug that matches no event must 404. Rendering a plate for it tells a ' +
      'person their link is stale when no such event ever existed, and returns ' +
      'an indexable 200 for every junk URL.',
  );
  assert.ok(
    !/return <InvalidTokenScreen \/>;/.test(branch),
    'The stale-token plate is back on the no-such-event path — it answers a ' +
      'different question.',
  );
  // …and it must SURVIVE for the case it was written for.
  assert.match(
    INVITE,
    /<InvalidTokenScreen \/>/,
    'The stale-token screen was deleted entirely. An event that exists with a ' +
      'revoked or expired join token still needs it — that is not a 404.',
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 2026-08-24 · W2-A — the three guest-tree files where a refused read rendered
// as a confident absence. Each of these pages had reads whose error was thrown
// away, and every resulting "nothing here" state ACCUSES SOMEBODY: the guest of
// arriving wrongly, or the couple of not having done their seating. None of
// those accusations is recoverable by the person reading it.
// ─────────────────────────────────────────────────────────────────────────────

const SEAT = readFileSync(join(HERE, '..', 'seat', 'page.tsx'), 'utf8');
// (find-my-table left 6 Dec 2026: its page is gone, the address forwards to find-seat — lib/legacy-redirects.ts.)
const EMPTY_STATES = readFileSync(join(HERE, '..', '_components', 'empty-states.tsx'), 'utf8');

test('the seat pass never blames the guest for a read that failed', () => {
  // 🔴 THE SHARPEST ONE. A discarded error made the guest read look like "you
  // are not a guest here", so the page told somebody who had just scanned their
  // own invitation to go and open their invitation.
  // ⚠ Anchored on the BINDING, not on the first `.from('guests')`: this file
  // has THREE guest reads and the first is the token lookup. The positional
  // version of this assertion failed against a correct fix, which is how the
  // third read got found.
  assert.match(
    SEAT,
    /const \{ data: guestRowAsTyped, error: guestErr \}/,
    'the seat pass guest read discards its error — a blip tells the ticket holder to go and get a ticket',
  );
  assert.match(SEAT, /if \(guestErr\) return/, 'the error is bound but never acted on');
  // The token lookup is the third, and the most alarming: a failed read told a
  // guest their QR had been replaced.
  assert.match(
    SEAT,
    /if \(tokenGuestErr \|\| tokenTableErr\)/,
    'a failed token lookup still renders as a dead QR',
  );
});

test('a failed read never renders as "the floor plan is on its way"', () => {
  // That sentence is a claim about the COUPLE'S progress. Produced by our own
  // outage it is simply untrue, and the guest cannot act on it.
  // (A4-34, 25 Nov: both pages read through the guest-safe seat-plan reader, `fetchPublicTables`, which throws on a refused read;
  // each page catches it into its own honest answer. 27 Nov: the read also names each table — `guestTablesWithShownNames`,
  // lib/table-auto-name.server.ts — and that read throws on a refusal too. 15 Dec: the rows then pass through
  // `rejoinedGuestMapTables` (lib/your-seat-picture.server.ts) so a serpentine saved apart stands welded on the pass's map,
  // as on "Your seat" — a display step that never throws, so the pin is the same property with one line between: the
  // two reads that CAN refuse are still inside the `try`, and its `catch` still answers `failed: true`.)
  assert.match(
    SEAT,
    /try \{\s*const saved = await guestTablesWithShownNames\(admin, eventId, await fetchPublicTables\(admin, eventId\)\);\s*return \{ rows: await rejoinedGuestMapTables\(admin, eventId, saved\), failed: false \};\s*\} catch \{\s*return \{ rows: \[\], failed: true \};/,
    'seat: the tables read discards its error',
  );
});

test('a failed event read is never rendered as "no such celebration"', () => {
  // notFound() tells a guest holding a printed QR that their wedding is not a
  // real page, and returns an indexable 200-shaped 404 for a transient blip.
  for (const [name, src] of [['seat', SEAT]] as const) {
    assert.match(src, /error: eventErr/, `${name}: the event read discards its error`);
    assert.match(
      src,
      /if \(eventErr\) throw/,
      `${name}: a failed event read still reaches notFound()`,
    );
  }
});

test('the honest failure surface blames nobody', () => {
  // It must not reuse any of the three accusing sentences.
  const at = SEAT.indexOf('function SeatCouldNotLoad');
  assert.notEqual(at, -1, 'the failure surface is gone');
  // ⚠ BOUNDED BY THE NEXT TOP-LEVEL DECLARATION, NOT BY `\n}`. The first `\n}`
  // after the name closes the DESTRUCTURED PARAMETERS, so the slice was 57
  // characters and every `!includes` below passed over nothing at all. A
  // negative assertion over an empty slice always passes — measured: the
  // mutation that put "is being arranged" in this component's title stayed
  // GREEN. The length assertion is what makes the collapse visible.
  const nextDecl = SEAT.slice(at + 10).search(/\n(?:export |function |async function |\/\/ ─)/);
  const body = SEAT.slice(at, nextDecl === -1 ? undefined : at + 10 + nextDecl);
  assert.ok(body.length > 400, `the failure surface slice collapsed to ${body.length} chars`);
  for (const accusation of ['Open this from your invitation', 'is being arranged', 'on its way']) {
    assert.ok(
      !body.includes(accusation),
      `the failure surface reuses an accusing absence: "${accusation}"`,
    );
  }
});

test('the unreachable photos plate cannot be wired up saying "the couple"', () => {
  // ⚖ NOT A DEFECT AND DELIBERATELY NOT REWORDED — its own comment records the
  // decision, and rewording a string no guest can reach is a fix nobody sees.
  // What IS a defect is wiring it up as-is: a birthday's guests would read "The
  // couple's photos will appear here." This converts that comment's warning
  // into the thing that fails if somebody does it.
  const wiredUp = /kind=["']photos["']|kind:\s*['"]photos['"]/.test(
    readFileSync(join(HERE, '..', '_components', 'site-body.tsx'), 'utf8'),
  );
  const stillSaysCouple = /photos: 'The couple’s photos will appear here\.'/.test(EMPTY_STATES);
  assert.ok(
    !(wiredUp && stillSaysCouple),
    'the photos plate is now reachable while still hardcoding "the couple" — take the organiser word from _lib/event-words.ts, as every other room does',
  );
});
