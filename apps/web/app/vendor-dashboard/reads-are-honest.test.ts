/**
 * reads-are-honest.test.ts — a supplier's screen may not state an absence it
 * did not measure.
 *
 * ── The defect, in one sentence ────────────────────────────────────────────
 * Supabase RESOLVES with `{ error }` instead of throwing. So a refused read —
 * a phantom column, a stale enum value, an unapplied migration, a missing
 * grant — arrives as `data: null`, `?? []` turns it into an empty list, and the
 * page says "you have none" to somebody who has some. On the supplier's side
 * that sentence is read by a person running their business:
 *
 *   packages ......... "No packages yet. Build one" → to a shop already selling
 *   earnings ......... ₱0 pending · ₱0 released · ₱0 on hold
 *   partnerships ..... an incoming proposal waiting on THEM simply is not there
 *   manpower ......... claimable paid gigs, reported as hosts posting none
 *   calendar ......... "isn't part of your current plan. Upgrade" → to a payer
 *   production sheet . "No portion rules yet" → to a caterer, on the day
 *
 * ── What this file pins, and why it is only the render layer ───────────────
 * The 15 files below RENDER (16 until S-PR2 retired clients/surface.tsx). An absence in them becomes a claim on screen, so
 * the error has to be bound and, where it changes what is stated, said.
 *
 * ⚠ `actions.ts` FILES ARE DELIBERATELY OUT OF SCOPE. There an absence DENIES —
 * `const { data: profile } = …; if (!profile) return { error }` — and failing
 * closed is the fix, not the defect. Pulling them in would make this guard cry
 * wolf on ~160 correct call sites, and a guard that cries wolf teaches you to
 * skim past the one time it is right.
 *
 * 🛡 Mutation-checked: each rule was broken on purpose, the occurrence count
 * printed before and after to prove the sabotage landed, and the test confirmed
 * RED before being trusted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Every supplier-facing file whose reads were made honest on 2026-08-18.
 * A new unbound read in any of them fails this test.
 */
const RENDER_FILES = [
  'activities/page.tsx',
  // (calendar/surface.tsx — retired by S-PR3; its reads moved into customers/page.tsx's Dates, listed below)
  // (clients/surface.tsx — retired by S-PR2; its reads moved into customers/page.tsx, listed below)
  'clients/[eventId]/page.tsx',
  'clients/[eventId]/production-sheet/page.tsx',
  'contracts/surface.tsx',
  'customers/page.tsx',
  // (earnings/surface.tsx — retired by S-PR4; its reads moved into Customers › Money, listed here)
  'customers/_components/money-segment.tsx',
  // (locked-qr/page.tsx — a redirect since S-PR3; its ledger read moved into the one QR codes page)
  'invite/page.tsx',
  'manpower/surface.tsx',
  'on-the-day/page.tsx',
  'packages/page.tsx',
  'partnerships/page.tsx',
  'services/_components/services-manager.tsx',
  'shop/page.tsx',
  'website/page.tsx',
];

const code = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '');

const read = (rel: string) => code(readFileSync(join(HERE, rel), 'utf8'));

/**
 * `const { data: { user } } = await supabase.auth.getUser()` is the session
 * read, not a table read: it has no `{ error }` half worth branching on, and
 * every one of these files already redirects when `user` is absent. Exempt by
 * SHAPE, not by a file name, so the exemption cannot quietly widen.
 */
const AUTH_DESTRUCTURE = /const\s*\{\s*\n?\s*data:\s*\{\s*user\s*\}/;

test('every read on a supplier-facing screen binds the error it may be refused with', () => {
  const offenders: string[] = [];
  for (const rel of RENDER_FILES) {
    const src = read(rel);
    // Each `const { data … }` destructure, with the text up to its closing brace.
    for (const match of src.matchAll(/const\s*\{[^}]*\bdata\b[^}]*\}/g)) {
      const destructure = match[0];
      if (AUTH_DESTRUCTURE.test(destructure)) continue;
      if (/\berror\b/.test(destructure)) continue;
      const line = src.slice(0, match.index).split('\n').length;
      offenders.push(`${rel}:${line} → ${destructure.replace(/\s+/g, ' ').slice(0, 60)}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    'A read here can be REFUSED, and an unbound error means the refusal ' +
      'arrives as `data: null` and renders as "you have none". Bind it, log it ' +
      'with logQueryError(…, "graceful_degrade"), and where the absence changes ' +
      `what the screen states, say so on screen. Offenders: ${offenders.join(' · ')}`,
  );
});

test('the screens that state an absence carry a measured flag, not just a log line', () => {
  // POSITIVE CONTROL. Rule 1 can be satisfied by binding an error and throwing
  // it away — logging never changed a single pixel. These six are the surfaces
  // where the empty state is a CLAIM about the supplier's own work, so each one
  // must gate that claim on whether the read actually happened.
  const mustGate = [
    'packages/page.tsx',
    // The QR codes page measures the ledger; its Issued fold (the component it hands the rows to) says the refusal.
    'invite/page.tsx+invite/_components/qr-codes.tsx',
    'partnerships/page.tsx',
    'activities/page.tsx',
    'clients/[eventId]/production-sheet/page.tsx+clients/[eventId]/production-sheet/production-sheet-body.tsx',
    'website/page.tsx',
  ];
  const missing = mustGate.filter((rel) => {
    const src = rel.split('+').map(read).join('\n');
    return !/Measured|measured/.test(src) || !/We couldn/.test(src);
  });
  assert.deepEqual(
    missing,
    [],
    'Each of these renders "you have none" somewhere. That sentence must be ' +
      'gated on a measured flag AND the refusal must be visible to the person ' +
      `reading it. Missing: ${missing.join(', ')}`,
  );
});

test('a refused read never renders as a money figure or a headcount of zero', () => {
  // The two places a zero is worst: the supplier's payout totals, and the live
  // headcount on the screen they open at the venue on the day.
  // S-PR4: the old Earnings page is Customers › Money — the reads in `money-segment.tsx`, the drawing in `money-view.tsx`.
  const earnings = read('customers/_components/money-segment.tsx');
  const moneyView = read('customers/_components/money-view.tsx');
  assert.match(
    earnings,
    /payoutsMeasured\s*\?/,
    'Payout records must be drawn only when the payouts were actually read; ' +
      'an unread list is said, and ₱0 is a claim that nothing is owed.',
  );
  assert.doesNotMatch(
    earnings,
    /const (pending|paid|onHold)Centavos = payouts\s*\n?\s*\.filter/,
    'Reintroducing the direct reduce puts the zero back.',
  );
  // 🔴 THIS TEST COULD NOT SEE THE WORSE HALF OF ITS OWN PAGE. Both assertions
  // above are about the payouts read, which REFUSES. The EARNINGS read on the
  // same page succeeded and returned `[]` — the year-to-date tile printed ₱0
  // and the ledger said "No confirmed payments yet." to a supplier who had been
  // paid ₱5,350, and this guard stayed green through all of it. A silent empty
  // is the failure it was written to catch, so it must be named here too.
  // The rule itself is EXECUTED in `lib/the-earnings-page-never-invents-a-zero.test.ts`
  // and `lib/vendor-money.test.ts`; these lines only hold the page to the modules that decide it.
  assert.match(
    earnings,
    /year = moneyYear\(earningsView\(earningsRead\), today\)/,
    'The year figure must come from `earningsView` through `moneyYear`, which is ' +
      'null — "Couldn’t load" — when the ledger was not read. A raw total prints ₱0.',
  );
  assert.match(
    moneyView,
    /\) : year === null \? \([\s\S]{0,200}Couldn&rsquo;t load your year[\s\S]{0,400}year\.months\.length === 0 \? \(/,
    'An unread ledger and a shop nobody has paid rendered the same empty box. ' +
      'The year must branch on the read before it branches on the count.',
  );

  const dayOf = read('on-the-day/page.tsx');
  // 🪤 THIS ASSERTION WAS DECORATIVE ON ITS FIRST DRAFT AND THE MUTATION RUN
  // CAUGHT IT. It was written as `(invited|attending)`, which one match
  // satisfies — so restoring the zero on the invited half left the attending
  // half matching and the guard stayed GREEN (measured: 2 → 1 occurrences, still
  // passing). A count over a file cannot say WHICH half is still right. Both
  // halves are now named separately.
  for (const half of ['invited', 'attending'] as const) {
    assert.match(
      dayOf,
      new RegExp(`briefMeasured \\? brief\\?\\.pax\\.${half} \\?\\? 0 : null`),
      `The day-of ${half} count must be null when the brief was not read. ` +
        '"0 / 0 attending" is not a number anybody should set a room up from.',
    );
  }
});

// Owner 2026-11-10: with the completed-events read refused, the Shop cover printed "—" in the events slot, which read
// as "Verified — Pro plan". `completedEvents` is null ONLY when `lib/shop-badges.server.ts` was refused (no row is 0).
test('the Shop face says when a number could not be read — never "—" or 0', () => {
  // RE-AIMED (five tabs, 1 Dec 2026): the cover's events count left with the pinned row; the face's three numbers
  // (views · inquiries · cards live) each say "Couldn’t read" over a refused read.
  const cover = read('shop/_components/shop-cover.tsx');
  assert.match(cover, /const READ_FAILED = 'Couldn\u2019t read';/);
  assert.match(cover, /\{value === null \? READ_FAILED : formatCount\(value\)\}/, 'a face number must say it was not read');
  assert.doesNotMatch(cover, /value \?\? ['"`]?(?:0|\u2014)/, 'an unread number drew 0 or "—"');
  const page = read('shop/page.tsx');
  assert.match(page, /views: totals \? totals\.views : null,/, 'the page must hand a refused read on as null, not 0');
  assert.match(page, /inquiries: totals \? totals\.inquiries : null,/);
});
