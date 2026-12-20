/**
 * the-sign-in-card-says-why.test.ts — a stranger sent to sign in from the supplier view is told why, and /login and
 * /open-shop each have exactly one <h1>.
 *
 * ── WHAT THE WALK FOUND (public-site walk, 20 Dec 2026) ──────────────────────
 * A signed-out visitor who pressed a supplier-browsing link — the footer's "Suppliers", the 404's "Browse suppliers",
 * /marketplace's "Browse the marketplace" (twice), /suppliers' "Browse every verified supplier", "Try it" on
 * /features/compare — landed on a bare "Sign in" card with no explanation. And /login and /open-shop had no <h1>.
 *
 * ── THE RULINGS ──────────────────────────────────────────────────────────────
 * Owner, 16 Nov 2026: signed out, `/` is the promotional front door ONLY — a stranger signs in to see the supplier
 * view. That is NOT changed here (test 2 holds it).
 * Owner, 24 Nov 2026 ("too many texts we want it simple"): the card's head is the mark over ONE title, no sentence.
 * Decision by Ship, 20 Dec 2026, on the owner's standing word that day — "you do not ask decisions from me": the card
 * opened from the supplier view says one plain line, "Sign in to browse suppliers." It is said IN the title's slot
 * (like the guest's "Sign in to open it."), so no second line is added and nothing moves.
 *
 * ── WHAT THIS GUARDS ─────────────────────────────────────────────────────────
 *   1. The words, and that they are keyed off `next` — the address the redirect already carries — never a new param.
 *   2. Every affected link's address still sends a stranger to /login, and the `next` it carries is one the card reads.
 *   3. A `next` that is not the supplier view (Home, a search, a shop, a dashboard) keeps the plain "Sign in".
 *   4. The card draws the line in its one title; a business door and a guest keep their own titles.
 *   5. /login: the card's title is the page's one <h1>; the pop-up over a page keeps <h2>.
 *   6. /open-shop: the layer's title is the page's one <h1>, same look; a step that draws its own <h1> says so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { SUPPLIER_SIGN_IN_WORDS, nextOpensSupplierView } from '@/lib/discover-suppliers';
import { signedOutRedirect, SERVICE_CARDS_SEE_ALL_HREF } from '@/lib/discover-six-parts';
import { safeNext } from '@/lib/safe-next';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (rel: string) => stripComments(readFileSync(resolve(WEB, rel), 'utf8'));

const CARD = src('app/login/_components/sign-in-card.tsx');
const DATA = src('app/login/_components/login-data.ts');
const PAGE = src('app/login/page.tsx');

/** The `next` the sign-in page is handed for a signed-out open of `/` with these parameters. */
function nextFor(params: Record<string, string>): string | null {
  const to = signedOutRedirect(params);
  if (!to) return null;
  const url = new URL(to, 'https://x.invalid');
  assert.equal(url.pathname, '/login', 'a stranger is sent to sign in');
  return safeNext(url.searchParams.get('next'));
}

test('1 · the words are the ruled line, keyed off `next` and no new parameter', () => {
  assert.equal(SUPPLIER_SIGN_IN_WORDS.title, 'Sign in to browse suppliers.');
  assert.match(DATA, /forSuppliers:\s*!door\s*&&\s*nextOpensSupplierView\(next\)/, 'the view reads `next`');
  const params = DATA.slice(DATA.indexOf('export type LoginSearchParams'), DATA.indexOf('export type LoginView'));
  assert.doesNotMatch(params, /\b(from|why|reason|browse|suppliers?)\?:/, 'a new query parameter was added for it');
});

test('2 · every supplier-browsing link still asks a stranger to sign in, and its `next` is read', () => {
  assert.equal(SERVICE_CARDS_SEE_ALL_HREF, '/?browse=1');
  // The address each affected control opens (the compare "Try it" is sent on to it by middleware).
  for (const rel of [
    'app/_components/marketing/reskin-footer.tsx',
    'app/not-found-links.tsx',
    'app/(shell)/marketplace/page.tsx',
    'app/(shell)/suppliers/(index)/page.tsx',
    'middleware.ts',
  ]) {
    assert.match(src(rel), /\/\?browse=1/, `${rel} no longer opens the supplier view`);
  }
  const next = nextFor({ browse: '1' });
  assert.equal(next, '/?browse=1', 'sign-in returns to the same address');
  assert.equal(nextOpensSupplierView(next), true);
  // A category or a filter is the supplier view too.
  assert.equal(nextOpensSupplierView(nextFor({ category: 'photo', city: 'Cebu' })), true);
});

test('3 · any other `next` keeps the plain card', () => {
  for (const next of ['/', '', null, undefined, '/?q=cake', '/?stories=1', '/dashboard', '/dashboard?browse=1', '/a-shop', '/suppliers', '//evil.com/?browse=1', 'https://evil.com/?browse=1', '/?browse=']) {
    assert.equal(nextOpensSupplierView(next), false, `"${next}" is not the supplier view`);
  }
  // A search alone asks for sign-in too, but it is Discover's own search, not the supplier view.
  assert.equal(nextOpensSupplierView(nextFor({ q: 'cake' })), false);
});

test('4 · the card says it in its ONE title; a door and a guest keep theirs', () => {
  const head = CARD.slice(CARD.indexOf('<div className="hr-si-head">'), CARD.indexOf('</HeadingTag>'));
  assert.ok(head.length > 0, 'the heading slot was not found');
  assert.match(
    head,
    /door\s*\?\s*DOOR_SIGN_IN_WORDS\[door\]\.title\s*:\s*forGuest\s*\?\s*GUEST_SIGN_IN_WORDS\.title\s*:\s*forSuppliers\s*\?\s*SUPPLIER_SIGN_IN_WORDS\.title\s*:\s*'Sign in'/,
  );
  assert.equal((head.match(/<(p|span|small)\b/g) ?? []).length, 0, 'a sentence was added to the head (owner 24 Nov: one title)');
  assert.match(PAGE, /forSuppliers=\{view\.forSuppliers\}/, '/login does not hand the card the reason');
});

test('5 · /login has one <h1>: the card’s title. The pop-up keeps <h2>', () => {
  assert.match(CARD, /const HeadingTag = pageHeading \? 'h1' : 'h2';/);
  assert.match(CARD, /pageHeading = false,/, 'the pop-up over a page must not draw a second <h1>');
  assert.equal((CARD.match(/<HeadingTag\b/g) ?? []).length, 1);
  assert.doesNotMatch(CARD, /<h1\b/);
  assert.match(PAGE, /<SignInCardModal[\s\S]*?\bpageHeading\b[\s\S]*?\/>/, '/login’s card is not the page heading');
  assert.doesNotMatch(PAGE, /<h1\b/, 'a second heading on /login');
  assert.doesNotMatch(src('app/login/_components/sign-in-card-modal.tsx'), /<h1\b/);
  assert.doesNotMatch(src('app/_components/auth/sign-in-here-panel.tsx'), /pageHeading/, 'the pop-up claims the page’s <h1>');
});

test('6 · /open-shop has one <h1>: the layer’s title, with the same look', () => {
  const rise = src('app/_components/rise/rise-screen.tsx');
  const title = rise.slice(rise.indexOf('export function RiseTitle'), rise.indexOf('export type RiseScreenProps'));
  assert.match(title, /const Tag = pageTitle \? 'h1' : 'b';/);
  assert.match(title, /pageTitle = false/, 'a door over a page must keep its bold title');
  assert.match(title, /className="m-0 block truncate text-\[17px\] font-bold leading-tight text-ink"/, 'the title changed its look');
  // Both shapes of the layer (the risen screen on a phone, the panel on desktop) draw that one title.
  assert.match(rise, /<RiseTitle id=\{headingId\} pageTitle=\{pageTitle\}>/);
  assert.match(src('app/vendor-dashboard/_components/shop-door-screen.tsx'), /<RiseTitle id=\{headingId\} pageTitle=\{pageTitle\}>/);
  // The open-shop layer is the page, unless the step draws its own <h1> in the body.
  const layer = src('app/open-shop/_components/open-shop-layer.tsx');
  assert.match(layer, /pageTitle=\{!head\.ownHeading\}/);
  for (const rel of ['app/open-shop/_components/claim-door.tsx', 'app/open-shop/_components/open-shop-wizard.tsx']) {
    const s = src(rel);
    assert.equal((s.match(/<h1\b/g) ?? []).length, 1, `${rel}: expected the one body <h1>`);
    assert.match(s, /ownHeading:/, `${rel} draws an <h1> beside the head’s`);
  }
  for (const rel of ['app/open-shop/logo/_components/add-your-logo.tsx', 'app/open-shop/invite/page.tsx']) {
    assert.doesNotMatch(src(rel), /<h1\b|ownHeading/, `${rel}: the head’s title is the <h1>`);
  }
});
