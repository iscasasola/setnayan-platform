/**
 * 🎫 THE STUB IS A TICKET — rendered (owner 2026-12-08: "we want to be able to create visual stubs with the supplier's
 * logo … claim stubs will animate being used/torn"; approved drawing `claim_stub_tickets_2026-12-08_fable.html`; owner
 * "Yes, all six", 8 Dec). The words, order, torn and count are held by `lib/every-scanner-gives-the-guest-a-stub.test.ts`;
 * this renders the pieces and holds what the guest sees.
 *
 *   1 · the logo: the shop's own picture with its saved crop; none on file → the service's own icon, same slot (answer
 *       5); a picture that will not load swaps to the icon.
 *   2 · the ticket: a claim-once stub is whole before its scan and torn after, with its number on the torn end; a pass
 *       is never torn — it carries a count stamp. Every stub is a press that opens it big (answer 1).
 *   3 · the opened stub (the tall ticket): logo, service, number large; a pass lists the times it was used.
 *   4 · the guest's own ticket on Live: with stubs, the strip hangs under the tear line ("11 stubs · 1 ready now", the
 *       logos, "+6"), still ONE main button and no second QR; with none, the ticket is exactly as it was.
 *   5 · Me: the strip hangs under the ticket picture for a real ticket only — the picture (the PNG "Save my ticket"
 *       keeps) and the Apple Wallet pass are untouched (answer 4).
 *   6 · motion is house motion only: transform and opacity, the motion tokens, and a reduced-motion rule.
 *
 * Sabotage (recorded in the PR): draw the icon even with a logo → 1 red; tear a pass → 2 red; drop the strip from the
 * Live ticket → 4 red; draw the strip on the pending ticket → 5 red; a raw `320ms` in the stylesheet → 6 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { claimStubView, sortedStubViews, stubStrip, type ClaimStub } from '@/lib/claim-stubs';
import { StubTicket, StubTicketTall, StubStrip } from './claim-stub-ticket';
import { ArrivalActionRow } from './arrival-action';

(globalThis as unknown as { React: unknown }).React = React;

const NOW = Date.parse('2026-12-18T12:30:00Z');
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const LOGO = 'https://media.example/pabaon.png';
const stub = (s: Partial<ClaimStub>): ClaimStub => ({
  key: 'k',
  service: 'Souvenir / Giveaways',
  stubLine: null,
  tile: 'souvenir_giveaways',
  shop: 'Pabaon PH',
  logo: null,
  logoFrame: null,
  mode: 'once',
  claims: [],
  window: null,
  ...s,
});
const ticket = (s: ClaimStub) => html(React.createElement(StubTicket, { stub: s, view: claimStubView(s, NOW), onOpen: () => {} }));

test('1 · the shop’s logo with its crop; none → the service’s own icon in the same slot', () => {
  const withLogo = ticket(stub({ logo: LOGO, logoFrame: { x: 40, y: 60, zoom: 120 } }));
  assert.match(withLogo, /data-stub-logo=""[^>]*><img src="https:\/\/media\.example\/pabaon\.png"/, 'the shop’s logo is drawn');
  assert.match(withLogo, /object-position:40% 60%/, 'with its saved crop (readLogoFrame → logoFrameStyle)');
  assert.doesNotMatch(withLogo, /data-stub-logo="icon"/);
  const none = ticket(stub({ logo: null }));
  assert.match(none, /class="st-lg st-lg-none[^"]*" data-stub-logo="icon"><svg/, 'no logo: the service’s icon, same round slot');
  const t = src('app/[slug]/_components/claim-stub-ticket.tsx');
  assert.match(t, /onError=\{\(\) => setBroken\(true\)\}/, 'a logo that will not load swaps to the icon');
  assert.match(t, /el\.complete && el\.naturalWidth === 0 && el\.currentSrc\) setBroken\(true\)/, '…even one that failed before the page woke up');
});

test('2 · whole before the scan, torn after with its number; a pass is stamped, never torn; every stub is a press', () => {
  const before = ticket(stub({}));
  assert.match(before, /<li class="st-tk "/, 'To claim: whole');
  assert.match(before, /<button type="button" class="st-tk-press" aria-haspopup="dialog"/, 'the stub is a press that opens it');
  assert.match(before, /To claim/);
  const after = ticket(stub({ claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }));
  assert.match(after, /<li class="st-tk st-torn st-done"/, 'Claimed: torn, and dimmed as used');
  assert.match(after, /data-stub-end=""[^]*?#0089/, 'the number is on the torn end');
  const pass = ticket(stub({ mode: 'unlimited', claims: [3, 2, 1].map((n) => ({ number: n, state: 'received' as const, at: '8:12 pm' })) }));
  assert.match(pass, /<li class="st-tk st-pass"/, 'a pass: a plain line, never torn');
  assert.doesNotMatch(pass, /st-torn/);
  assert.match(pass, /data-stub-stamp="" aria-label="Claimed 3 times"[^>]*>×3</, 'its count stamp');
  const ready = ticket(stub({ mode: 'ordered_received', claims: [{ number: 43, state: 'ready', at: '7:52 pm' }] }));
  assert.match(ready, /<li class="st-tk st-torn st-ready"/, 'Ready: torn at the order, on the accent paper');
});

test('3 · the stub opened: the tall ticket, logo and number large; a pass lists every time it was used', () => {
  const tall = (s: ClaimStub) => html(React.createElement(StubTicketTall, { stub: s, view: claimStubView(s, NOW), eventLine: 'Ana & Miguel', headingId: 'h' }));
  const ready = tall(stub({ logo: LOGO, mode: 'ordered_received', claims: [{ number: 43, state: 'ready', at: '7:52 pm' }] }));
  assert.match(ready, /Ana &amp; Miguel/);
  assert.match(ready, /<h2 id="h"[^>]*>Souvenir \/ Giveaways<\/h2>/, 'the heading the sheet is labelled by');
  assert.match(ready, /Ordered 7:52 pm/);
  assert.match(ready, /class="st-bt-num[^"]*"[^>]*>#0043</, 'the number, large');
  const pass = tall(stub({ mode: 'unlimited', claims: [{ number: 131, state: 'received', at: '8:12 pm' }, { number: 97, state: 'received', at: '8:02 pm' }, { number: 54, state: 'received', at: '7:40 pm' }] }));
  assert.match(pass, /8:12 pm · 8:02 pm · 7:40 pm/, 'every time it was used, from the stub’s own claims');
  assert.match(tall(stub({})), /Given at the booth/, 'no number yet: said, never a blank');
});

test('3b · ✍ the supplier’s one line: under the service name, small and big; none → nothing at all', () => {
  const LINE = 'Two 4R prints in 10 min';
  const small = ticket(stub({ stubLine: LINE }));
  assert.match(small, /Souvenir \/ Giveaways<\/span><span class="[^"]*\btruncate\b[^"]*text-sn-sm[^"]*" data-stub-line="">Two 4R prints in 10 min<\/span><span class="text-sn-sm text-ink\/65">Pabaon PH/, 'directly under the service name, before the shop: small, one line that never wraps');
  const tallOf = (s: ClaimStub) => html(React.createElement(StubTicketTall, { stub: s, view: claimStubView(s, NOW), eventLine: null, headingId: 'h' }));
  assert.match(tallOf(stub({ stubLine: LINE })), /<\/h2><span class="[^"]*\btruncate\b[^"]*text-sn-base[^"]*" data-stub-line="">Two 4R prints in 10 min<\/span>/, 'the opened stub carries it under its heading');
  for (const s of [stub({ stubLine: null }), stub({})]) {
    assert.doesNotMatch(ticket(s), /data-stub-line/, 'no line: nothing drawn on the stub — no gap, no placeholder');
    assert.doesNotMatch(tallOf(s), /data-stub-line/, '…nor on the opened stub');
  }
  assert.match(ticket(stub({})), /Souvenir \/ Giveaways<\/span><span class="text-sn-sm text-ink\/65">Pabaon PH/, 'the shop follows the service name directly');
});

const STRIP = { name: 'Ana Reyes', table: 'Table 7', tableUnreadable: false, extraSeats: 1 };
const DAY = { kind: 'day-of', label: 'Show my QR', href: '/sample#site-pass', note: null } as const;
const ELEVEN = (): ClaimStub[] => [
  ...Array.from({ length: 9 }, (_, i) => stub({ key: `s${i}`, logo: `${LOGO}?${i}` })),
  stub({ key: 'used', claims: [{ number: 1, state: 'received', at: '6:00 pm' }] }),
  stub({ key: 'ready', mode: 'ordered_received', claims: [{ number: 43, state: 'ready', at: '7:52 pm' }] }),
];

test('4 · Live: the strip hangs under the day ticket’s tear line — one main button, no second QR; no stubs, no tear line', () => {
  // The day template (#8907) owns the ticket: one frame, the table big, "Show my QR". The stubs' strip hangs under its
  // dashed tear line, drawn bare (the ticket's frame holds it).
  const strip = stubStrip(sortedStubViews(ELEVEN(), NOW))!;
  const out = html(React.createElement(ArrivalActionRow, { action: DAY, strip: STRIP, stubs: { strip, href: '#your-stubs' } }));
  assert.match(out, /data-ticket-strip=""[^]*Show my QR[^]*data-ticket-stubs=""[^]*data-stub-strip=""/, 'the strip under the tear line, after the button');
  assert.match(out, /<div data-ticket-stubs="" class="st-in-ticket border-t border-dashed/, 'the ticket’s own dashed tear line holds it');
  assert.match(out, /<a class="st-vt-strip st-strip-bare" data-stub-strip="" aria-label="Your stubs: 11 stubs, 1 ready now" href="#your-stubs"/, 'a press jumps to Your stubs');
  assert.match(out, /\+6</, 'five logos, then +6');
  assert.match(out, /st-lg-ready/, 'the Ready one ringed');
  assert.equal((out.match(/href="\/sample#site-pass"/g) ?? []).length, 1, 'still ONE main button');
  assert.doesNotMatch(out, /<img[^>]*qr/i, 'no second QR');
  const bare = html(React.createElement(ArrivalActionRow, { action: DAY, strip: STRIP }));
  assert.match(bare, /data-ticket-strip=""/, 'no stubs: the day ticket still draws');
  assert.doesNotMatch(bare, /data-ticket-stubs|st-vt|data-stub-strip/, 'no stubs: no tear line, no strip');
});

test('5 · Me: the strip under the ticket picture, for a real ticket only; the picture and the Wallet pass untouched', () => {
  const t = src('app/[slug]/_components/guest-ticket.tsx');
  assert.match(t, /\{state === 'pass' && stubs \? \(\s*<div className="st-vt">\s*<StubStrip strip=\{stubs\.strip\} href=\{stubs\.href\} alone \/>/, 'a real ticket only, hung alone');
  assert.ok(t.indexOf('<TicketPicture') < t.indexOf('<StubStrip'), 'under the picture');
  const page = src('app/[slug]/page.tsx');
  assert.match(page, /stubs=\{meStubStrip \? \{ strip: meStubStrip, href: `#\$\{STUB_YOUR_STUBS_ID\}` \} : null\}/);
  for (const untouched of ['lib/pass-card.server.ts', 'lib/wallet-pass.ts', 'app/api/guest/pass-card/route.ts']) {
    assert.doesNotMatch(src(untouched), /claim-stub|ClaimStub|stubStrip/, `${untouched} carries no stubs (owner answer 4)`);
  }
  const strip = stubStrip(sortedStubViews(ELEVEN(), NOW))!;
  const alone = html(React.createElement(StubStrip, { strip, href: '#your-stubs', alone: true }));
  assert.match(alone, /class="st-vt-strip st-alone"/);
});

test('6 · house motion only: transform and opacity, the tokens, and reduced motion', () => {
  const css = src('app/[slug]/_components/claim-stubs.css');
  assert.doesNotMatch(css, /\d+m?s\b(?![\w-])/, 'no raw time — the --sn-m-* tokens only');
  assert.doesNotMatch(css, /cubic-bezier\(|#[0-9a-f]{3,6}\b/i, 'no raw easing or hex colour');
  for (const t of css.match(/transition:[^;]*/g) ?? []) {
    for (const prop of t.replace('transition:', '').split(',').map((x) => x.trim().split(/\s+/)[0])) {
      assert.ok(['transform', 'opacity', 'background-color', 'none'].includes(prop!), `only transform, opacity and the one colour fade move (${prop})`);
    }
  }
  assert.match(css, /\.st-torn \.st-tk-end \{\s*transform: translate\(6px, 2px\) rotate\(3deg\);/, 'the tear: 3° from its lower corner, a small drop');
  assert.match(css, /transform var\(--sn-m-move\) var\(--sn-m-spring\)/, 'Move 320 on Spring');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  const list = src('app/[slug]/_components/claim-stub-list.tsx');
  assert.match(list, /if \(reduced\) \{\s*end\?\.animate\(\[\{ opacity: 0\.2 \}, \{ opacity: 1 \}\], \{ duration: RISE_REDUCED_MS/, 'reduced: one 120 ms fade');
  assert.doesNotMatch(list, /duration:\s*\d/, 'no raw duration in the motion');
});
