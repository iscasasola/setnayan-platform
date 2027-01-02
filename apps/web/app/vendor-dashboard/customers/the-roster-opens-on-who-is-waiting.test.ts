/**
 * the-roster-opens-on-who-is-waiting.test.ts — the four rules of the Customers
 * roster, pinned against the SOURCE, because none of them can be reached by a
 * unit test that only imports the pure core.
 *
 * 🔑 WHY A SOURCE SCAN AT ALL. `lib/vendor-customer-pipeline.test.ts` proves the
 * DERIVATION — which lane a customer lands in, and that a masked row carries no
 * name. It cannot prove the PAGE still uses it, still renders it first, or still
 * asks the flag. A pure-core test passing while the screen has stopped calling
 * it is this repo's most-repeated guard failure.
 *
 * ⚠ EVERY RULE IS DERIVED FROM THE FILE, NEVER FROM A REMEMBERED LIST. The two
 * screens are resolved by reading the roster component's own imports rather than
 * being typed out here, so a component added to the roster inherits the checks.
 *
 * ⚠ COMMENTS ARE STRIPPED BEFORE MATCHING. Every rule below is NAMED in a
 * docblock somewhere in these files; a raw-source scan would find the words that
 * describe the defect and report the fix as the defect.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = join(HERE, 'page.tsx');
const ROSTER = join(HERE, '_components', 'customers-roster.tsx');

/** A real comment stripper — a line-prefix filter leaves block-comment bodies. */
function stripComments(src: string): string {
  let out = '';
  let i = 0;
  let mode: 'code' | 'line' | 'block' | 'str' | 'tpl' = 'code';
  let quote = '';
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    if (mode === 'code') {
      if (two === '//') { mode = 'line'; i += 2; continue; }
      if (two === '/*') { mode = 'block'; i += 2; continue; }
      if (src[i] === '"' || src[i] === "'") { mode = 'str'; quote = src[i]!; out += src[i]; i++; continue; }
      if (src[i] === '`') { mode = 'tpl'; out += src[i]; i++; continue; }
      out += src[i]; i++; continue;
    }
    if (mode === 'line') { if (src[i] === '\n') { mode = 'code'; out += '\n'; } i++; continue; }
    if (mode === 'block') { if (two === '*/') { mode = 'code'; i += 2; } else i++; continue; }
    if (mode === 'str') {
      if (src[i] === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
      if (src[i] === quote) mode = 'code';
      out += src[i]; i++; continue;
    }
    // tpl
    if (src[i] === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
    if (src[i] === '`') mode = 'code';
    out += src[i]; i++; continue;
  }
  return out;
}

const pageSrc = stripComments(readFileSync(PAGE, 'utf8'));
const rosterSrc = stripComments(readFileSync(ROSTER, 'utf8'));
/** The month sheet is on the page and is handed the month that was read (more may be handed beside it). */
const CALENDAR_DRAWS = /<ClientsMonthSheet\s+month=\{(?:monthPart\.month|\{ \.\.\.monthPart\.month\b[^}]*\})\}/;

/** ANTI-VACUITY. A stripper that eats everything makes every rule below pass. */
test('the sources are non-empty after stripping — this guard can actually fail', () => {
  assert.ok(pageSrc.length > 5_000, `page stripped to ${pageSrc.length} chars`);
  assert.ok(rosterSrc.length > 2_000, `roster stripped to ${rosterSrc.length} chars`);
  assert.ok(pageSrc.includes('CustomersPipeline'), 'the page body did not survive stripping');
});

// ── 1 · THE LANES COME FROM THE SHARED DERIVATION ─────────────────────────

test('the page derives lanes with customerLaneOf — it does not re-decide them', () => {
  assert.ok(
    /\bcustomerLaneOf\s*\(/.test(pageSrc),
    'the roster stopped calling customerLaneOf — a second derivation of "who is booked" has been written',
  );
  assert.ok(/\bgroupByLane\s*\(/.test(pageSrc), 'groupByLane is no longer used');
});

test('the page still passes the pool-reservation floor', () => {
  // 🔴 THE ANTI-REGRESSION, AND IT WAS UNGUARDED UNTIL A MUTATION SAID SO.
  // Deleting this one line from the page left the whole suite GREEN while a
  // customer with a live hold and no `event_vendors` row silently left the
  // roster — exactly the disappearance the floor exists to prevent, and
  // invisible because the pure core's own tests cannot see the call site.
  assert.ok(
    /\bpoolBooked\s*:/.test(pageSrc),
    'the page stopped passing poolBooked — a held date with no event_vendors row now vanishes from the roster',
  );
  assert.ok(
    /poolBooked:\s*bookedByEvent\.has\(/.test(pageSrc),
    'poolBooked is no longer derived from the live pool reservations',
  );
});

test('the page ASKS the handshake flag rather than assuming an answer', () => {
  // With the flag off, `lockRequestStateOf` can only answer locked/none, so the
  // "waiting on your yes" kind must be unreachable BY THE SAME ANSWER the
  // couple's screens get. A hardcoded boolean here is the §5.3 scenario.
  assert.ok(
    /isLockHandshakeEnabled\s*\(\s*\)/.test(pageSrc),
    'the customers page no longer consults isLockHandshakeEnabled',
  );
  assert.ok(
    !/const\s+handshakeEnabled\s*=\s*(true|false)\b/.test(pageSrc),
    'the handshake flag was hardcoded to a literal',
  );
});

// ── 2 · IT OPENS ON WHO IS WAITING ────────────────────────────────────────

test('the one Clients screen: the tiles, then the week / month, then the list (Build 2 #43a, v113; Clients, cleaner 19 Nov)', () => {
  /*
    🔁 REVERSED BY THE CONTROLLER'S #43 (8 Nov, measured against v113): this test held "the roster ABOVE the month"
    ("Customers opens on who is waiting"). v113 — the contract — draws ONE screen: calendar → tiles → Overdue/Unread → the
    day-headed list. Who is waiting is still the first thing the LIST says (the lanes, waiting first, inside each day).
  */
  const PIN = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '_components', 'customers-pin.tsx'), 'utf8');
  assert.ok(pageSrc.indexOf('<CustomersRoster') > 0, 'the roster is not rendered at all');
  assert.match(pageSrc, CALENDAR_DRAWS, 'the calendar stopped rendering — nothing was meant to be removed');
  // Clients, cleaner (owner "Yes, all three", 19 Nov): ONE tiles row (Overdue / Unread folded in) heads the screen, then
  // the week at rest (the month on "Whole month"), then the list.
  assert.match(PIN, /\{body\}\s*<div id="calendar" className="scroll-mt-24">\s*<CustomersCalendar \{\.\.\.month\} oneScreen onPicked=\{onPicked\} after=\{rest\} \/>/, 'the tiles are not over the month');
  const body = PIN.slice(PIN.indexOf('const body = title ?'), PIN.indexOf('const rest = ('));
  assert.ok(body.indexOf('tilesRow') > -1, 'the one screen lost its tiles row');
  assert.match(PIN.slice(PIN.indexOf('const rest = ('), PIN.indexOf('const content =')), /\{lists\}/, 'the list is not under the month');
});

test("'waiting' is the first lane in the shared order", async () => {
  const { CUSTOMER_LANES } = await import('@/lib/vendor-customer-pipeline');
  assert.equal(
    CUSTOMER_LANES[0],
    'waiting',
    'the lane order changed — the roster renders lanes in this order, so this IS the page order',
  );
});

// ── 3 · THE RENDERER TAKES THE NAME FROM THE DERIVATION ONLY ─────────────

test('the roster never reaches for a name except behind identityRevealed', () => {
  // The derivation already nulls the name; this catches the OTHER direction —
  // a renderer that goes back to the raw event for a label.
  assert.ok(
    !/\beventName\b/.test(rosterSrc),
    'the roster component reads an event name directly, going around the mask',
  );
  assert.ok(
    /identityRevealed\s*\?/.test(rosterSrc),
    'the initials no longer branch on identityRevealed — every masked row would print initials of the placeholder',
  );
});

test('the roster names its customers and invents no stand-in for a name', () => {
  // ── WHAT THIS TEST USED TO SAY ──────────────────────────────────────────
  // It required the page to call the SHIPPED `fetchInquiryMaskMeta` +
  // `inquiryPlaceholderLabel`, so that a second, subtly different anonymisation
  // path could not be written locally. That mask was retired by the owner on
  // 2026-09-08 ("we do not need to hide anything, since no more tokens"), and
  // its concern inverts cleanly: the risk is no longer a second way to HIDE a
  // name, it is a locally-invented stand-in that quietly keeps hiding one.
  //
  // ⚠ `\b` IS STILL LOAD-BEARING on the positive assertion. Measured on the old
  // rule: renaming the call to `DISABLED_fetchInquiryMaskMeta(` left the
  // original as a SUBSTRING and the guard stayed green while the mask was gone.
  // The 2026-09-08 form of this check pinned `revealed: true` on the page —
  // and stayed green for eleven days while the derivation ignored that flag
  // for every WAITING row (owner report 2026-09-19). The flag is gone; the
  // behaviour is pinned where it is decided, in vendor-customer-pipeline.test.ts
  // ("the fallback appears ONLY when the name is genuinely null"). Here: the
  // page must hand the derivation the real name, from the admin-scoped read.
  assert.ok(
    /eventName:\s*\n?\s*eventNameByEvent\.get\(eventId\)/.test(stripComments(pageSrc)),
    'the roster no longer passes the event display_name into the derivation',
  );
  assert.ok(
    !/\brevealed\s*:/.test(stripComments(pageSrc)),
    'a reveal flag is back on the roster — the name is not a thing to be revealed',
  );
  for (const ghost of ['inquiryPlaceholderLabel', 'fetchInquiryMaskMeta', 'INQUIRY_MASK_UNKNOWN']) {
    assert.ok(
      !new RegExp(`\\b${ghost}\\s*[({]`).test(pageSrc),
      `the retired mask helper ${ghost} is back on the roster`,
    );
  }
  // A local re-implementation would not import the helper at all, so also
  // refuse the sentence it produced.
  assert.ok(
    !/planning a \$\{|planning an? /.test(stripComments(pageSrc)),
    'the roster is building a "A couple planning a …" descriptor by hand',
  );
});


// ── 3b · THE HOLDING EXPOSURE ─────────────────────────────────────────────

test('the date-clash count is computed over EVERY customer, not the filtered list', () => {
  // 🔴 THE ONE WAY THIS FEATURE GOES QUIETLY WRONG. `rosterRows` is already
  // narrowed by the `?lane=` chip; counting clashes from it would make the
  // warning vanish the moment a shop pressed "Booked" — a warning that
  // disappears when you look away is worse than no warning.
  assert.ok(
    // 2026-10-28: over every LISTED customer — `derived` less only the chats the shop archived (`shopListed`).
    /holdingByDate\(shopListed\)/.test(pageSrc) && /const shopListed = derived\.filter\(\(r\) => !archivedOff\.has\(r\.eventId\)\)/.test(pageSrc),
    'holdingByDate is no longer computed over the full listed set',
  );
  assert.ok(
    !/holdingByDate\(rosterRows\)/.test(pageSrc),
    'the clash count is computed from the FILTERED rows — it would vanish under a chip',
  );
});

test('the roster is handed the clash map and one shared "now"', () => {
  assert.ok(/holdingPerDate=\{holdingPerDate\}/.test(pageSrc), 'the clash map is not passed');
  // One clock for the derivation AND the render, so a customer cannot sit one
  // side of the quiet boundary in the lane count and the other on the row.
  assert.ok(/nowMs=\{rosterNowMs\}/.test(pageSrc), 'the render uses a second clock');
  assert.ok(
    !/customerLaneOf\([\s\S]{0,400}?Date\.now\(\)/.test(pageSrc),
    'the derivation reads the clock itself instead of the shared instant',
  );
});

test('the quiet signal is the thread’s LAST activity, not its first reply', () => {
  // `vendor_first_reply_at` is the FIRST reply, so a thread alive for weeks
  // would read as quiet for weeks. Measured and rejected before the build.
  assert.ok(
    /lastActivityAt:\s*t\.updated_at/.test(pageSrc),
    'the holding lane is no longer fed by the thread’s last activity',
  );
  assert.ok(
    !/lastActivityAt:\s*t\.vendor_first_reply_at/.test(pageSrc),
    'the quiet signal was switched to the FIRST reply — a live thread would read as cold',
  );
});

// ── 4 · WHAT MUST NOT COME BACK ───────────────────────────────────────────

test('no waitlist lane, and no unreachable status pill map', () => {
  // Three of the old STATUS_PILL's five entries could never be produced. A
  // waitlist chip is worse than unreachable: picking somebody off the waitlist
  // does nothing today and still reports success.
  assert.ok(
    !/const\s+STATUS_PILL\s*[:=]/.test(pageSrc),
    'STATUS_PILL is back — its locked/whitelist/waitlist entries were unreachable by construction',
  );
  assert.ok(
    !/'waitlist'/.test(rosterSrc),
    'a waitlist lane appeared on the roster; its only action is a no-op that reports success',
  );
});

test('the money note stays off a masked row', () => {
  // A balance beside "A couple planning a wedding in Metro Manila" narrows an
  // anonymous row to a person by the figure attached to it.
  assert.ok(
    /r\.lane\s*===\s*'waiting'\s*\)\s*return null/.test(pageSrc.replace(/\s+/g, ' ')) ||
      /if\s*\(\s*r\.lane\s*===\s*'waiting'\s*\)\s*return\s+null/.test(pageSrc),
    'moneyNote no longer returns null for a waiting row',
  );
});

test('the retired "Book of business" lives ON People — outside clients and kept notes, one list (S-PR2)', () => {
  // It sat behind the roster's ⋯ (2026-10-01) and opened the Clients page. The
  // plan retires that page (owner 2026-10-08, answer 4 "Remove the Old One"):
  // its booked and in-conversation customers ARE roster rows, and the two
  // things only it showed — outside clients and kept notes — are drawn on
  // People. A redesign is exactly when a control goes missing, so both are
  // pinned to a LIVE branch of this page.
  const people = stripComments(readFileSync(join(HERE, '_components', 'people-more.tsx'), 'utf8'));
  assert.match(pageSrc, /\.filter\(\(b\) => b\.source === 'external_client'\)/, 'People no longer reads the outside clients');
  assert.match(pageSrc, /const outsidePage = paginate\(/, 'the outside clients are not paged before they render');
  // 2026-10-28: under the Booked door (they are booked customers), after the Setnayan rows.
  assert.match(pageSrc, /\{isBooked \? \(\s*<OutsideClientRows\b/, 'the outside clients are not drawn on People');
  assert.match(people, /removeBlock/, 'an outside client can no longer be removed');
  // 📇 Five tabs (1 Dec 2026): the kept notes moved from the foot to Show and sort › Show › Notes kept — a refused read
  // says so, none says none.
  assert.match(pageSrc, /notes: !keptNotesMeasured \?[\s\S]{0,300}keptNotes\.length > 0 \?[\s\S]{0,40}<KeptNotesFold\b/, 'the kept notes are not a Show list');
  assert.equal(/\?open=clients/.test(rosterSrc + pageSrc), false, 'a door still names the retired Clients fold');
});

test('Add (the thumb row) opens the SHIPPED outside-client import (owner answer 3)', () => {
  // "+ on Customers adds an outside client" — and the shipped way to take one
  // is `importExternalClient`. A second add-client mechanism would be a second
  // way to write a block; the Add sheet posts the same action, back to People.
  const add = stripComments(readFileSync(join(HERE, '_components', 'outside-client-add.tsx'), 'utf8'));
  assert.match(pageSrc, /<OutsideClientAdd\b[\s\S]{0,300}action=\{importExternalClient\}/, 'Add no longer posts the shipped import');
  assert.match(pageSrc, /startOpen=\{search\.add === 'outside'\}/, '?add=outside (an older link) no longer opens it');
  assert.match(add, /<NotThroughForm\b[^>]*action=\{action\}/, 'the sheet does not post the action it is handed');
  // S-PR3: the same sheet is Dates' Add too — it comes back to where it was opened, Events unless told Dates.
  assert.match(add, /returnTo = 'events'/, 'the import no longer comes back to Events by default');
  assert.match(add, /name="return_to" value=\{returnTo\}/, 'the sheet does not post where it came from');
  const peopleAdd = pageSrc.slice(pageSrc.indexOf('<OutsideClientAdd'), pageSrc.indexOf('/>', pageSrc.indexOf('<OutsideClientAdd')));
  assert.doesNotMatch(peopleAdd, /returnTo=/, 'Events’ Add is sent somewhere else');
  const actions = stripComments(readFileSync(join(HERE, '..', 'calendar', 'actions.ts'), 'utf8'));
  // 2026-10-30: Events is the hub itself (no `seg`); `people` — the view's old name — still comes back to it.
  assert.match(actions, /returnTo === 'events' \|\| returnTo === 'people'\) \{[\s\S]{0,200}new URLSearchParams\(\{ notice \}\)/, 'the action does not bring the outcome back to Events');
});

test('every fold door lands somewhere on this page', () => {
  // The folds carry `#customer-tools`; the month carries `#calendar`. Both ids
  // must exist, or the tap opens a section the reader is never scrolled to.
  assert.ok(/id="customer-tools"/.test(pageSrc), 'the #customer-tools anchor is gone from the page');
  // Build 2 #43a: the month — and its anchor — is mounted by the one screen's CustomersPin.
  const pin = readFileSync(join(HERE, '_components', 'customers-pin.tsx'), 'utf8');
  assert.ok(/id="calendar"/.test(pin) && CALENDAR_DRAWS.test(pageSrc), 'the #calendar anchor is gone from the page');
});
