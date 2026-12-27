/**
 * ✨ NOBODY DECORATES A PHOTO THAT CANNOT BE SENT (guest walk after the event, 27 Dec 2026). A decorated photo is sent as a
 * shot taken now, so the guest camera's gate decides it. The page asks that gate before it opens, the decorator asks it
 * when a photo is picked and again before it sends, and a photo that was not taken is theirs to keep on the phone.
 * And 📲 "Add photos from your phone" opens on the open camera as it does on the closed one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { cameraTakesShotsNow } from './papic-live-look';

(globalThis as { React?: unknown }).React = React;
const need = createRequire(import.meta.url);
type Row = Record<string, unknown>;
let event: Row = {};
let asked = '';
let refused = false;
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const admin = {
  from: () => {
    const q: Record<string, unknown> = {};
    q.select = (c: string) => ((asked = c), q);
    q.eq = () => q;
    q.maybeSingle = async () => (refused ? { data: null, error: { message: 'refused' } } : { data: Object.fromEntries(asked.split(',').map((c) => [c.trim(), event[c.trim()] ?? null])), error: null });
    return q;
  },
};
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => admin };
    if (request.endsWith('lib/supabase/server')) return { createClient: async () => ({}) };
    if (request.endsWith('lib/guest-session')) return { ...(load.call(this, request, ...rest) as object), readGuestSession: async () => ({ event_id: 'ev-1', guest_id: 'g-1', qr_token: 'tok' }) };
    if (request.endsWith('lib/papic-guest')) return { ...(load.call(this, request, ...rest) as object), eventPapicGuestAccess: async () => 'on' };
    if (request.endsWith('lib/kwento-access')) return { ...(load.call(this, request, ...rest) as object), eventKwentoEnabled: async () => false };
    if (request.endsWith('_components/kwento-decorator')) return { KwentoDecorator: () => 'THE DECORATOR' };
    return load.call(this, request, ...rest);
  };
}
const page = need('../app/papic/decorate/page') as typeof import('../app/papic/decorate/page');
const look = need('../app/api/papic/event-look/route') as typeof import('../app/api/papic/event-look/route');
const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const evening = (ago: number): Row => ({ display_name: 'Ligaya & Dante', event_date: day(-ago) });

test('the page opens while the cameras take shots, and says they are closed otherwise, with the way back', async () => {
  const cases: Array<[string, Row, boolean]> = [
    ['three weeks after', evening(20), false],
    ['three weeks after, opened early by the host', { ...evening(20), papic_guest_capture_early: true }, false],
    ['a month before', evening(-30), false],
    ['a month before, opened early by the host', { ...evening(-30), papic_guest_capture_early: true }, true],
    ['no date', { display_name: 'x' }, true],
  ];
  for (const [what, ev, opens] of cases) {
    event = ev;
    const html = renderToStaticMarkup((await page.default()) as React.ReactElement);
    assert.equal(html.includes('THE DECORATOR'), opens, what);
    if (!opens) assert.match(html, /Guest cameras (have closed|open on the day)[\s\S]*href="\/papic\/me\/tok"[\s\S]*Back to my photos/, what);
    const answer = (await (await look.GET(new Request('https://x.test/api/papic/event-look?open=1'))).json()) as { open?: string };
    assert.equal(answer.open === 'open', opens, `${what}: the decorator's own question`);
  }
  const plain = (await (await look.GET(new Request('https://x.test/api/papic/event-look'))).json()) as object;
  assert.deepEqual(Object.keys(plain), ['style'], 'a camera that did not ask hears nothing more than before');
});

test('a read that failed is never "closed": the page lets them in, and the question stays unanswered', async () => {
  event = evening(20);
  refused = true;
  try {
    assert.match(renderToStaticMarkup((await page.default()) as React.ReactElement), /THE DECORATOR/);
    const res = await look.GET(new Request('https://x.test/api/papic/event-look?open=1'));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'unreadable' });
  } finally {
    refused = false;
  }
});

test('no answer decides nothing; only a plain "closed" does', async () => {
  const real = globalThis.fetch;
  const reply = (r: () => Promise<Response>) => (globalThis.fetch = r as typeof fetch);
  try {
    reply(async () => Response.json({ style: 'ORIG', open: 'closed' }));
    assert.equal(await cameraTakesShotsNow(), false);
    reply(async () => Response.json({ style: 'ORIG', open: 'open' }));
    assert.equal(await cameraTakesShotsNow(), true);
    for (const none of [async () => Response.json({}, { status: 500 }), async () => Response.json({ style: 'ORIG' }), async () => Promise.reject(new Error('no signal'))]) {
      reply(none);
      assert.equal(await cameraTakesShotsNow(), null);
    }
  } finally {
    globalThis.fetch = real;
  }
});

test('the decorator asks when a photo is picked and before it sends; closed means nothing is queued and the work is kept', () => {
  const src = read('app/papic/decorate/_components/kwento-decorator.tsx');
  assert.match(src.slice(src.indexOf('const onPickPhoto'), src.indexOf('const pushHistory')), /cameraTakesShotsNow\(\)/);
  const save = src.slice(src.indexOf('const save = useCallback'), src.indexOf('const keepOnPhone'));
  const ask = save.indexOf('(await cameraTakesShotsNow()) === false');
  assert.ok(ask > 0 && ask < save.indexOf('saveShot('), 'asked before the photo is queued');
  assert.match(save.slice(ask, save.indexOf('saveShot(')), /setOfferPhone\(true\);[\s\S]*return;/);
  assert.match(src, /offerPhone && !done \? \([\s\S]{0,200}label="Save to my phone"/);
});

test('"Decorate a photo" is offered only while the gate would take it', () => {
  const src = read('app/papic/me/[token]/page.tsx');
  assert.match(src, /const canDecorate = guestCaptureGate\(\{ \.\.\.guest\.gate \}\)\.state === 'open';/);
  assert.match(src, /\{canDecorate \? \(\s*<RiseDoor/);
});

test('"Add photos from your phone", pressed while the camera is open, opens that sheet there, once', () => {
  assert.match(read('app/papic/guest/page.tsx'), /<PapicGuestCapture[\s\S]*addPhonePressed=\{asksToAddPhonePhotos\(sp\?\.add\)\}/);
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(cam, /useState\(addPhonePressed && Boolean\(uploadOwner\) && !seat\)/);
  assert.match(cam, /searchParams\.delete\(ADD_PHONE_PHOTOS_PARAM\);\s*window\.history\.replaceState/);
});
