/** Me for a guest who said they can't come: no hour to arrive by, and no words about a ticket they don't have. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guestMePartsShown } from './guest-me-parts';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}
const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

test('no hour to arrive by after a no; everyone else keeps it, and the other parts stay', () => {
  const facts = { role: 'Bridesmaid', wear: true, arriveBy: '6:00 AM', comingWith: ['Ben Cruz'] };
  const shown = (saidNo?: boolean) => guestMePartsShown({ getIn: 'list', listed: true, facts, saidNo });
  assert.ok(shown().includes('arrive'));
  assert.deepEqual(shown(true), shown(false).filter((p) => p !== 'arrive'));
  assert.match(read('app/[slug]/_components/site-body.tsx'), /saidNo: guest\.rsvp_status === 'declined',\s*facts: \{ \.\.\.meFactsHere/);
});

test('"Keep this invitation" names no ticket, draws none, and the link is not called one', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { MeKeepInvitation } = await import('../app/[slug]/_components/me-keep-invitation');
  const drawn = (saidNo: boolean) =>
    renderToStaticMarkup(
      React.createElement(MeKeepInvitation, {
        state: { kind: 'offer' },
        eventId: 'e-1',
        slug: 'maria-jose',
        personalLink: 'https://www.setnayan.com/maria-jose?invite=abc',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        termsCarried: false,
        ticketNames: 'Maria & Jose',
        saidNo,
      } as never),
    );
  const words = (html: string) => html.replace(/<[^>]+>/g, ' ');
  assert.match(words(drawn(false)), /ticket/i, 'the test proves nothing: a coming guest reads of no ticket either');
  assert.match(drawn(false), /data-keep-art/);
  assert.match(drawn(true), /Keep this invitation/);
  assert.doesNotMatch(words(drawn(true)), /ticket|photos of you|at the door/i);
  assert.doesNotMatch(drawn(true), /data-keep-art/);
  assert.match(read('app/[slug]/page.tsx'), /<MeKeepInvitation[\s\S]{0,600}saidNo=\{guest\.rsvp_status === 'declined'\}/);
});
