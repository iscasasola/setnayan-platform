/**
 * 👤 A HOST WITH NO NAME IS STILL A HOST (walk 13 Nov 2026). A brand-new couple account — no display name, no first
 * name — asked a supplier for a quote; "Hosted by" on the supplier's side said "No host has joined on Setnayan yet."
 * `hostsInOrder` dropped every member it could not name. It now lists them as "Host", keeping "Asked you" and the role.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostNameOf, hostsInOrder, UNNAMED_HOST } from '@/lib/supplier-event-lines';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

test('an unnamed host is listed, asked-you first, its role kept and never said twice', () => {
  const names = new Map([['u2', 'Claire']]);
  const roles = new Map<string, string | null>([
    ['u1', 'Host'],
    ['u2', 'Co-host'],
  ]);
  assert.deepEqual(hostsInOrder(['u1', 'u2'], 'u1', names, roles), [
    { name: UNNAMED_HOST, askedYou: true, role: null },
    { name: 'Claire', askedYou: false, role: 'Co-host' },
  ]);
  assert.deepEqual(hostsInOrder(['u1'], 'u1', new Map(), new Map([['u1', 'Bride']])), [{ name: UNNAMED_HOST, askedYou: true, role: 'Bride' }]);
  assert.deepEqual(hostsInOrder(['u1'], 'u1', new Map()), [{ name: UNNAMED_HOST, askedYou: true }]);
});

test('"Hosted by" draws the unnamed host, not "No host has joined"', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { EventLinesBody } = await import('@/app/vendor-dashboard/_components/event-lines');
  const html = renderToStaticMarkup(
    React.createElement(EventLinesBody, {
      lines: {
        eventId: 'e1',
        threadId: 't1',
        stage: 'asking',
        read: true,
        type: 'Birthday',
        celebrant: null,
        location: 'Pasig',
        date: 'May 22, 2027 · option',
        pax: null,
        hosts: hostsInOrder(['u1'], 'u1', new Map()),
        requested: [],
        alsoOffer: [],
        alsoBooked: [],
        forYou: [],
        firstEvent: null,
      },
    }),
  );
  assert.doesNotMatch(html, /No host has joined/);
  assert.match(html, /Asked you/);
  assert.match(html, /May 22, 2027 · option/);
});

// ── S4b (29 Nov re-measure): a stand-in is never a name ─────────────────────

test('S4b · "Someone —" and a lone dash are not names: the host is "Host", never "S— / Someone —"', async () => {
  for (const stand of ['Someone —', 'Someone', '—', ' - ', '', null]) {
    assert.equal(hostNameOf({ display_name: stand, first_name: null }), null, `${JSON.stringify(stand)} read as a name`);
  }
  // A stand-in display name falls to a real first name; a real display name is kept as typed.
  assert.equal(hostNameOf({ display_name: 'Someone —', first_name: 'Claire' }), 'Claire');
  assert.equal(hostNameOf({ display_name: 'Ana & Marco', first_name: 'Ana' }), 'Ana & Marco');

  // The server's name map is built through it, so the unnamed host reaches "Hosted by" as UNNAMED_HOST.
  const server = stripComments(readFileSync(join(import.meta.dirname, 'supplier-event-lines.server.ts'), 'utf8'));
  assert.match(server, /const n = hostNameOf\(u\);\s*if \(n\) nameOf\.set\(u\.user_id, n\);/);
  const nameOf = new Map<string, string>();
  for (const u of [{ user_id: 'u1', display_name: 'Someone —', first_name: '' }]) {
    const n = hostNameOf(u);
    if (n) nameOf.set(u.user_id, n);
  }
  const hosts = hostsInOrder(['u1'], 'u1', nameOf);
  assert.deepEqual(hosts, [{ name: UNNAMED_HOST, askedYou: true }]);

  const { renderToStaticMarkup } = await import('react-dom/server');
  const { EventLinesBody } = await import('@/app/vendor-dashboard/_components/event-lines');
  const html = renderToStaticMarkup(
    React.createElement(EventLinesBody, {
      lines: { eventId: 'e1', threadId: 't1', stage: 'asking', read: true, type: 'Birthday', celebrant: null, location: null, date: null, pax: null, hosts, requested: [], alsoOffer: [], alsoBooked: [], forYou: [], firstEvent: null },
    }),
  );
  assert.doesNotMatch(html, /Someone|S—/, 'a stand-in name reached "Hosted by"');
});
