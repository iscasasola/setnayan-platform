/**
 * whose-page-is-this.test.ts — A PHONE SIGNED IN AS ONE GUEST, OPENING ANOTHER GUEST'S LINK (guest walk, 25 Dec 2026).
 *
 * ⚖ Asked for in the walk: "say plainly whose page this is and offer a clear way to open B's. Never switch silently, and
 * never show B's details before that choice." The page answered as the signed-in guest without a word, and its arrival
 * step then wrote that guest's own pass over the other one, so the second tap could not even ask.
 *
 * Held: the notice's words and buttons on the REAL component · it never carries the other guest's name while it asks ·
 * every page it can land on draws it · the arrival step waits while it asks · an opened invitation is never offered to,
 * filled from, or bound to the account that opened it.
 *
 * Sabotages seen red (each restored): `theirFirstName` drawn while asking · `AdoptSeatSession` mounted while asking ·
 * the `has_own_seat` refusal removed · the reply prefilled from the signed-in account.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WhosePage } from './whose-page';

(globalThis as unknown as { React: unknown }).React = React;
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const draw = (p: Partial<React.ComponentProps<typeof WhosePage>>) =>
  renderToStaticMarkup(createElement(WhosePage, { slug: 'maria-and-jose', mode: 'asks', ...p }));

test('it says whose page this is, never whose link it is, and offers both ways', () => {
  const html = draw({ ownFirstName: 'Eufemia', theirFirstName: 'Indalecia' });
  assert.match(html, /This link is for another guest\./);
  assert.match(html, /You’re signed in as Eufemia, so this is your page\./);
  assert.doesNotMatch(html, /Indalecia/, 'the other guest is named before the choice');
  assert.match(html, /action="\/maria-and-jose\/open-as-pass"[\s\S]*value="open"[\s\S]*Open theirs/);
  assert.match(html, /action="\/maria-and-jose\/sign-out"[\s\S]*Stay on mine/);
});

test('once opened, every page of theirs says so and leads back', () => {
  const html = draw({ mode: 'opened', ownFirstName: 'Eufemia', theirFirstName: 'Indalecia' });
  assert.match(html, /You’re viewing Indalecia’s invitation\./);
  assert.match(html, /value="back"[\s\S]*Back to yours/);
});

test('every action is a POST pill — a link would be run by a prefetch', () => {
  for (const mode of ['asks', 'opened'] as const) {
    const html = draw({ mode });
    assert.doesNotMatch(html, /<a\b/);
    const forms = html.match(/<form[^>]*>/g) ?? [];
    assert.ok(forms.length > 0 && forms.every((f) => /method="post"/.test(f)));
    assert.equal((html.match(/min-h-\[44px\]/g) ?? []).length, forms.length);
  }
});

test('the hub, the landing and the reply all draw it, and the hub’s arrival step waits for the answer', () => {
  const page = src('../page.tsx');
  assert.match(page, /<WhosePage\b/);
  assert.match(page, /guestViewer\.kind === 'seat' && !isEditorCanvas && !asksWhosePage \?/, 'the arrival step drops the other pass unasked');
  assert.match(page, /const heldPassFirstName = heldPassGuestId && !asksWhosePage \?/, 'the other guest’s name is read before the choice');
  assert.match(src('../invite/enter/page.tsx'), /\{whosePage\}/);
  assert.match(src('../invite/reply/page.tsx'), /<WhosePage slug=\{home\} mode="asks"/);
});

test('an opened invitation is never offered to, filled from, or bound to the account that opened it', () => {
  assert.match(src('../page.tsx'), /const keepNode = openedTheirs \? null :/);
  assert.match(src('../page.tsx'), /const profileDetailsAhead = viewerAccount\?\.id && !openedTheirs/);
  assert.match(src('../invite/reply/page.tsx'), /const user = canvas \|\| hostOpened \? null : signedIn;/);
  assert.match(src('../invite/enter/page.tsx'), /!canvas && !openedTheirs && account\.kind !== 'host_viewing'/);
  const link = src('../../../lib/link-guest-account.ts');
  const refusal = link.indexOf("reason: 'has_own_seat'");
  assert.ok(refusal > 0 && refusal < link.indexOf('.upsert('), 'the refusal must come before anything is written');
  assert.match(src('../../../lib/event-account-link.ts'), /if \(row && !theirsNotMine &&/);
});
