import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

/**
 * ⚖ Owner 2026-09-21: "pressing buttons inside the guest list should not clear
 * the whole page. only the body." Measured on the live page: Roster ↔ Wedding
 * March kept the same header element on screen; Share the link removed the
 * whole guest list 185ms after the click, because it was a link to another
 * page. It renders the invite panel in this page's body now.
 */

const G = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'guests');
const read = (...p: string[]) => stripComments(readFileSync(join(G, ...p), 'utf8'));

test('the guest list renders the invite panel as Guests ⚙’s sheet', () => {
  const page = read('page.tsx');
  // ⤷ Maker PR 4f: the third segment is SETUP; until PR 4d builds its rows the
  // shipped panel is its body, handed to GuestsScreen's `setup` slot.
  // ⚙ 2026-10-27 (settings per menu): the panel is Guests ⚙'s sheet, drawn with the page for the couple (not only on
  // `?gview=share`), handed the page's own guest read — so the ⚙ opens it in place.
  assert.match(page, /setup=\{\s*viewer\.isCouple \? \(\s*<Suspense\b[\s\S]{0,300}?<InvitePanel\b/, 'Guests ⚙ no longer renders the panel');
  assert.match(page, /<InvitePanel eventId=\{eventId\} guestsRead=\{guestsRead\} requests=\{pendingClaimsCount\} \/>/, 'the panel is not handed the page’s own guest read');
});

test('the invite page renders the moved share panel — no second copy of the invite to drift', () => {
  /* 2026-10-07 (DECISION_LOG "GUESTS › SETUP"): the guest list's third tab is
     Setup (`invite-panel.tsx`); the share panel moved whole to
     `share-link-panel.tsx` and the invite page renders it. */
  const invitePage = read('invite', 'page.tsx');
  assert.match(invitePage, /<ShareLinkPanel eventId=\{eventId\} \/>/, 'the invite page stopped using the share panel');
  // The markup lives once. If the invite page grows its own QR again, the two
  // doors can show two different links.
  assert.ok(!/QRCode\.toString\(/.test(invitePage), 'the invite page builds its own QR again — a second copy of the panel');
});

test('🔒 the panel asks for itself who may send — and Regenerate is never shown to anyone but the couple', () => {
  // Whoever may send invitations reads the link here; anybody else a note. The
  // panel holds REGENERATE, which kills the current link and every printed QR.
  const panel = read('invite', '_components', 'share-link-panel.tsx');
  const check = panel.search(/\.eq\('member_type', 'couple'\)/);
  const regen = panel.search(/<RegenerateQrButton\b/);
  assert.ok(check > -1, 'the panel no longer asks whether the viewer is the couple');
  assert.ok(regen > check, 'Regenerate renders before — or without — the couple check');
  assert.match(panel, /if \(!membership && !maySend\) \{\s*return \(/, 'a viewer who may not send is not stopped before the panel renders');
  assert.match(panel, /\{membership \? \(\s*<div[^>]*>\s*<RegenerateQrButton\b/, 'Regenerate is not kept to the couple');
  // A panel must never redirect: it would throw the host off the page it sits in.
  assert.ok(!/\bredirect\(/.test(panel), 'the panel redirects — it would yank the couple off the guest list');
});
