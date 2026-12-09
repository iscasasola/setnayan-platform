import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The couple tree and the vendor tree must not point at each other.
 *
 * ── WHAT HAPPENED ───────────────────────────────────────────────────────────
 * A signed-in account could not load the site at all. Safari ended with:
 *
 *     Load cannot follow more than 20 redirections
 *
 * and, before giving up, a `history.replaceState` storm — because the client
 * router counts every hop of a server redirect chain.
 *
 * `/dashboard` sent anyone whose `users.account_type` LABEL said `vendor` to
 * `/vendor-dashboard`. `/vendor-dashboard` sent anyone with no shop and no team
 * seat back to `/dashboard`. **Neither side was wrong on its own.** They were
 * answering the same question — "is this person a vendor?" — from two different
 * sources, and an account can satisfy one and not the other the moment a shop is
 * deleted without its label being reset. That is exactly how it reached
 * production: a test account's shop was deleted and the label left behind.
 *
 * 🔑 TWO SOURCES OF TRUTH FOR ONE FACT IS THE BUG. Not the redirects, which are
 * each individually correct and desirable.
 *
 * ── WHY THIS TEST IS SHAPED LIKE THIS ───────────────────────────────────────
 * It cannot execute two Next layouts, so it asserts the one structural property
 * that made the cycle possible: the hop TOWARDS the vendor tree must be
 * conditioned on the same predicate the vendor tree requires to keep you. If
 * someone ever re-conditions it on the bare label again, this fails.
 */

const WEB = process.cwd();
const COUPLE = readFileSync(join(WEB, 'app/dashboard/layout.tsx'), 'utf8');
const VENDOR = readFileSync(join(WEB, 'app/vendor-dashboard/layout.tsx'), 'utf8');

test('the vendor tree still bounces people who own nothing — to shop set-up, and set-up cannot bounce back blindly', () => {
  // Stated so the test documents BOTH halves. This redirect is not the bug and
  // must not be "fixed" by deleting it: a person with no shop has nothing to see
  // there.
  // ⚖ 2026-11-02 (supplier gate audit G7): it sends them to `/open-shop` — the set-up — instead of the couple board.
  // `/open-shop` sends a visitor back here ONLY when it read their own named shop row, i.e. the same fact
  // (`hasVendor` = owns a shop or holds a seat) that keeps them here, so the pair cannot close a loop on a label.
  // A PROVEN shop-less account (measured, none) → set-up; an unmeasured one → the couple board, as before.
  assert.match(VENDOR, /if \(vendorAccess === 'no-vendor'\) redirect\('\/open-shop'\);/, 'a shop-less account must land on shop set-up, not the couple board');
  assert.match(VENDOR, /if \(vendorAccess === 'unmeasured'\) redirect\('\/dashboard'\);/, 'the vendor tree no longer sends unmeasured visitors away');
  assert.match(VENDOR, /switcherData\.context\.hasVendor \? 'vendor' : switcherData\.context\.canOpenShop \? 'no-vendor' : 'unmeasured'/, 'no-vendor must mean MEASURED and none');
  const OPEN = readFileSync(join(WEB, 'app/open-shop/page.tsx'), 'utf8');
  // 2026-11-05: the forward is `redirect(landing)`, where `landing = shopConsolePath(next)` — always a page
  // of the vendor tree (Today by default; executed in lib/shop-console-path.test.ts). Same edge, same condition.
  assert.match(OPEN, /const landing = shopConsolePath\(next\);/, '/open-shop forwards to something other than a console page');
  const back = OPEN.split('\n').filter(
    // W1-B21 (16 Nov 2026): `redirect(planOfferPath(plan) ?? landing)` — the plan offer is a vendor-tree page too.
    (l) => (l.includes("redirect('/vendor-dashboard')") || /redirect\((?:planOfferPath\(plan\) \?\? )?landing\)/.test(l)) && !l.trim().startsWith('//'),
  );
  assert.ok(back.length > 0, '/open-shop no longer sends a shop owner on to their dashboard');
  for (const b of back) {
    // `hasNamedShop(row)` (lib/viewer-has-shop.ts) is the shop row's name, the one shared rule.
    assert.match(b, /business_name|hasNamedShop\(row\)/, `/open-shop bounces to the vendor tree on something other than the shop row: ${b}`);
  }
});

test('the hop TOWARDS the vendor tree cannot close a loop', () => {
  // 🔴 THE REGRESSION THIS EXISTS FOR. `account_type === 'vendor'` alone is a
  // claim; `hasVendorAccess` is the fact. Redirecting on the claim while the
  // other side keeps you on the fact is a closed loop.
  //
  // ⚠ WIDENED 2026-08-18, AND THE WIDENING IS THE POINT.
  // This asserted that the hop EXISTS and is conditioned on the fact. It
  // therefore failed the one change that makes the cycle *impossible* — deleting
  // the hop altogether. NO HOP IS STRICTLY SAFER THAN A CORRECTLY GUARDED HOP:
  // there is no edge left to close a loop with.
  // 🔑 A GUARD THAT PINS AN IMPLEMENTATION'S SPELLING FAILS ITS OWN REFACTOR.
  // Pin the QUESTION — "can /dashboard send someone to the vendor tree on a bare
  // label?" — and let the answer be either "it cannot, there is no hop" or "it
  // cannot, the hop checks the fact".
  const HOP = "redirect('/vendor-dashboard')";
  const hopAt = COUPLE.indexOf(HOP);

  if (hopAt === -1) {
    // No hop at all. Nothing can bounce. Assert it stays gone in the form that
    // matters — a bare-label redirect must not reappear in any spelling.
    assert.doesNotMatch(
      COUPLE,
      /account_type === 'vendor'[\s\S]{0,200}redirect\('\/vendor-dashboard'\)/,
      'a bare-label hop to the vendor tree came back — that is the 2026-08-10 outage',
    );
    return;
  }

  const upToRedirect = COUPLE.slice(COUPLE.indexOf("account_type === 'vendor'"), hopAt);
  assert.ok(
    upToRedirect.includes('hasVendorAccess'),
    "/dashboard redirects to /vendor-dashboard on the account_type LABEL alone. " +
      'The vendor tree sends anyone without a real shop or seat straight back, so ' +
      'an account whose label says vendor but owns nothing bounces forever — this ' +
      'took production down on 2026-08-10.',
  );
});

test('both sides read the same canonical helper', () => {
  // The helper is the single definition: owns a vendor_profiles row OR sits on
  // a vendor_team_members row. Two hand-rolled equivalents would drift back
  // apart, which is the whole failure being prevented.
  assert.match(COUPLE, /fetchUserRoleSummary/);
  const roles = readFileSync(join(WEB, 'lib/roles.ts'), 'utf8');
  assert.match(
    roles,
    /hasVendorAccess: vendorProfiles\.length > 0/,
    'the canonical rule moved — re-check both layouts against its new shape',
  );
});

test('the cheap check still comes first, so customers pay nothing', () => {
  // The authoritative lookup is a query. Running it for every signed-in couple
  // to catch a rare inconsistent account would be a real cost on the hottest
  // page in the product.
  //
  // ⚠ Same widening as above: with the hop removed there is no label check to
  // nest anything inside, and that is the CHEAPEST possible outcome — zero
  // queries rather than one nested behind a label. The cost rule only has
  // something to say when the label check exists.
  const labelAt = COUPLE.indexOf("account_type === 'vendor'");
  if (labelAt === -1) {
    assert.ok(true, 'no label branch at all — nothing to nest, and nothing to pay for');
    return;
  }
  const lookupAt = COUPLE.indexOf('fetchUserRoleSummary(');
  assert.ok(lookupAt > labelAt, 'the role lookup must be nested inside the label check');
});

test('the temporary outage probe is gone', () => {
  // It existed only to name this bug. Leaving instrumentation wrapping
  // history.replaceState in production forever is its own hazard.
  assert.doesNotMatch(
    readFileSync(join(WEB, 'app/layout.tsx'), 'utf8'),
    /HistoryStormProbe/,
    'the diagnostic probe is still mounted in the root layout',
  );
});
