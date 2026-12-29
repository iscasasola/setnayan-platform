/**
 * 🧾 WHO NEVER CARRIES A FEE, SAID TRUTHFULLY (owner 2026-11-16, "yes change the wording"; walk EB-289).
 *
 * The client card and the For Suppliers / For Coordinators pages said "imported and returning clients never carry a
 * fee". Untrue: a client who first came through Setnayan pays on the first booking AND every repeat
 * (Vendor_Monetization_Model_LOCKED_2026-07-25 §3). The line is now "Clients who found you outside Setnayan never
 * carry a fee." ⟲ The same day the owner closed the outside door too (answer 3, after d4899cd5 · 9fe95ebe · 1abf35b):
 * a booking nobody brought pays (since 9 Dec 2026: a verified shop's own client is free every time) — so "found you outside Setnayan" and "your own clients never carry a fee" are retired as well, and every page
 * quotes the ONE rule in `lib/booking-fee-who-words.ts`. This guard keeps all three old promises from coming back.
 *
 * Run: cd apps/web && npx tsx --test lib/no-fee-wording.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { bookingFeeForecast } from './booking-fee-disclosure';
import { FEE_OWN_CLIENT_LINE, FEE_FREE_CHIP, FEE_FREE_RULE, FEE_FREE_VERIFIED_ONLY, SUPPLIER_FREE_BOOKING_LINE } from './booking-fee-who-words';
import { aiAnswers, featuresFaqAnswers } from './seo/ai-answers';

const ROOT = join(__dirname, '..');
const NEW = FEE_FREE_RULE;
// The three retired promises: "returning clients…", "…found you outside Setnayan…" and "own clients…" next to
// "never carry a fee" / "always free" / "stay free".
const OLD =
  /(imported\s+(and|or)\s+returning|returning\s+clients|outside\s+Setnayan|own\s+clients)[^.]{0,60}(never\s+carr(y|ies)\s+(a|the)\s+(booking\s+)?fee|(are|is)\s+always\s+free|stay\s+free)/i;

function* files(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next' || n.startsWith('.')) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(tsx?|mdx?|json)$/.test(n) && !/\.test\.tsx?$/.test(n)) yield p;
  }
}

test('the retired "returning clients never carry a fee" wording is nowhere in app/, lib/ or components/', () => {
  const hits: string[] = [];
  let scanned = 0;
  for (const d of ['app', 'lib', 'components']) {
    try {
      statSync(join(ROOT, d));
    } catch {
      continue;
    }
    for (const f of files(join(ROOT, d))) {
      scanned++;
      const s = readFileSync(f, 'utf8').replace(/\s+/g, ' ');
      if (OLD.test(s)) hits.push(relative(ROOT, f));
    }
  }
  assert.ok(scanned > 500, `scanned only ${scanned} files — the walk is not reaching the app`);
  assert.deepEqual(hits, []);
});

test('the client card says the owner-approved sentence', () => {
  const f = bookingFeeForecast({ kind: 'not_sourced' } as Parameters<typeof bookingFeeForecast>[0], null);
  assert.ok(f && 'detail' in f && typeof f.detail === 'string');
  assert.ok((f as { detail: string }).detail.includes(NEW), (f as { detail: string }).detail);
});

/**
 * 19 Nov (DECISION_LOG "PROMOTION PAGES", item 4; controller ruling 20 Nov): no number of months on a public page. The
 * public pages say SUPPLIER_FREE_BOOKING_LINE; FEE_FREE_RULE is the in-app client card's only.
 * /for-coordinators (#8051) is on the line. /for-suppliers moved to the owner-APPROVED redesign of 23 Nov (v4.3.1, specs
 * `prototypes/for_suppliers_redesign_2026-11-23/`), whose ruling replaced its fee words with ONE rule line,
 * `FEE_OWN_CLIENT_LINE` ("a timed fee scene, fewer words") — held below, with the same no-months rule.
 */
const PUBLIC_PAGES = ['app/(shell)/for-coordinators/page.tsx'];
const SUPPLIER_FRONT = 'app/for-suppliers/_components/supplier-front-page.tsx';

test('the public pages say the free-booking line, and never a number of months', () => {
  assert.equal(SUPPLIER_FREE_BOOKING_LINE, 'Bring your own client and they book you free, every time.');
  assert.doesNotMatch(SUPPLIER_FREE_BOOKING_LINE, /month|year|\d/i, 'the public line names a period');
  for (const p of PUBLIC_PAGES) {
    const s = readFileSync(join(ROOT, p), 'utf8');
    assert.ok((s.match(/\{SUPPLIER_FREE_BOOKING_LINE\}/g) ?? []).length >= 2, `${p} no longer quotes SUPPLIER_FREE_BOOKING_LINE`);
    assert.ok(s.includes('{FEE_FREE_CHIP}'), `${p} lost the owner's chip words`);
    assert.doesNotMatch(s, /\bFEE_FREE_RULE\b/, `${p} quotes the in-app rule, which names a year`);
    assert.doesNotMatch(s.replace(/\s+/g, ' '), /for a year|12 months|for one year/i, `${p} names a number of months`);
  }
  assert.match(FEE_FREE_CHIP, /Bring your own client/);
  // /for-suppliers (redesign 23 Nov): the one rule line, from the one home of these words — never a number of months.
  const front = readFileSync(join(ROOT, SUPPLIER_FRONT), 'utf8');
  assert.ok(front.includes('{FEE_OWN_CLIENT_LINE}'), `${SUPPLIER_FRONT} lost the redesign's rule line`);
  assert.doesNotMatch(FEE_OWN_CLIENT_LINE, /month|year|\d/i, 'the rule line names a period');
  assert.doesNotMatch(front, /\bFEE_FREE_RULE\b/, `${SUPPLIER_FRONT} quotes the in-app rule, which names a year`);
  assert.doesNotMatch(front.replace(/\s+/g, ' '), /for a year|12 months|for one year/i, `${SUPPLIER_FRONT} names a number of months`);
});

/**
 * A FREE SHOP IS NOT TOLD ITS OWN CLIENTS BOOK FREE. The free booking is a VERIFIED shop's (9 Dec 2026, "BOOKING FEE —
 * ALL NINE RECOMMENDATIONS APPROVED", 7: "Unverified shops still pay"), so every place /for-coordinators and the answers
 * on /features promise it, the verified-only words follow in the same breath.
 */
test('the free-booking promise to a supplier says it is for verified shops', () => {
  assert.equal(FEE_FREE_VERIFIED_ONLY, 'Verified shops only.');
  for (const p of PUBLIC_PAGES) {
    const s = readFileSync(join(ROOT, p), 'utf8');
    const promises = s.match(/<p[^>]*>\{(?:SUPPLIER_FREE_BOOKING_LINE|FEE_FREE_CHIP)\}[^<]*<\/p>/g) ?? [];
    assert.ok(promises.length >= 3, `${p}: found ${promises.length} promises, expected at least 3`);
    for (const line of promises) assert.match(line, /\{FEE_FREE_VERIFIED_ONLY\}<\/p>$/, `${p}: ${line}`);
  }
  const answers = [...aiAnswers({ bookingFee: null }).map((a) => a.answer), ...featuresFaqAnswers().map((f) => f.a)];
  const said = answers.filter((a) => a.includes(SUPPLIER_FREE_BOOKING_LINE));
  assert.ok(said.length >= 2, `the free booking is said in ${said.length} answers, expected llms.txt's and /features'`);
  for (const a of said) assert.ok(a.includes(FEE_FREE_RULE), `an answer drops the verified-only words: ${a}`);
});
