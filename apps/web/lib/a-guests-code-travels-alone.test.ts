import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

// `server-only` throws outside a server bundle; the reader itself is what is under test.
const Mod = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = Mod._load;
let serverReads: unknown = null;
Mod._load = (request, ...rest) => {
  if (request === 'server-only') return {};
  if (/supabase\/admin(\.ts)?$/.test(request)) return { createAdminClient: () => serverReads };
  return load(request, ...rest);
};

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const D = 'app/dashboard/[eventId]';

test('the guest list and the card read names, tables and replies, never the codes', () => {
  const src = read('lib/guests.ts');
  for (const name of ['GUEST_FIELDS', 'GUEST_CARD_FIELDS']) {
    const columns = src.match(new RegExp(`const ${name} =\\s*'([^']+)'`))?.[1];
    assert.ok(columns && columns.includes('rsvp_status'), name);
    assert.doesNotMatch(columns, /qr_token/, name);
  }
});

test('the two desks read the codes on their own, only for somebody who may work them', () => {
  for (const desk of ['checkin', 'souvenirs']) {
    const src = read(`${D}/guests/${desk}/page.tsx`);
    assert.match(src, /const mayWork = viewer\.isCouple \|\| \(await limitedHelperRefusal\(eventId, 'guest_list'\)\) === null;/, desk);
    assert.match(src, /mayWork \? readGuestCodes\(supabase, eventId\) : Promise\.resolve\(null\)/, desk);
    assert.doesNotMatch(src, /qr_token/, desk);
  }
  for (const c of ['checkin/_components/checkin-desk', 'souvenirs/_components/souvenir-desk'])
    assert.match(read(`${D}/guests/${c}.tsx`), /data-desk-looks-only/, `${c} still offers a scan it cannot match`);
});

test('what a press at the souvenir table said stays while the code is still in view', () => {
  const src = read(`${D}/guests/souvenirs/_components/souvenir-desk.tsx`);
  const forgets = [...src.matchAll(/lastHitRef\.current = null;/g)];
  assert.equal(forgets.length, 1, 'the scan is forgotten somewhere else than when the code has left view');
  assert.match(src, /lastSeenRef\.current > CODE_LEFT_VIEW_MS\) \{\s+lastHitRef\.current = null;/);
});

test('a link to one guest is made only for somebody who may send it', () => {
  assert.match(read(`${D}/guests/_components/guest-card-data.ts`), /if \(!isCouple && !\(await maySendInvitations\(eventId\)\)\) return \{ code: null, closed: INVITATIONS_SENT_BY \};\s+return codes \? \{ code: codes\.get/);
  assert.match(read(`${D}/guests/_components/guest-card-body.tsx`), /SendInvite && !inviteClosed &&/, 'the card still offers to send');
  assert.match(read(`${D}/website/widgets/page.tsx`), /await maySendInvitations\(eventId\)\)\s+\? \(await readGuestCodes\(/);
  for (const p of ['guests/send/page.tsx', 'invitation/page.tsx', 'invitation/print/page.tsx']) {
    const src = read(`${D}/${p}`);
    assert.ok(src.indexOf('maySendInvitations(eventId)') < src.indexOf('readGuestCodes(supabase') && src.includes('maySendInvitations(eventId)'), p);
  }
});

test('a place card holds the finished picture: nothing in the file is named after a code', () => {
  const src = read(`${D}/seating/print/route.ts`);
  assert.doesNotMatch(src, /qr_token/);
  assert.match(src, /qrRef: withCodes \? `g-\$\{g\.guest_id\}` : null/);
  assert.match(src, /const withCodes = !withheld && \(viewer\.isCouple \|\| \(await mayHandOutGuestCodes\(eventId\)\)\);/);
  assert.match(read('app/api/website/qr/guest/[guestId]/route.ts'), /if \(!\(await mayHandOutGuestCodes\(guest\.event_id as string\)\)\) return/);
});

test('codes that were not read are said, not left out', async () => {
  const { readGuestCodes } = await import('./guest-codes.server');
  // Answers as the server does: at most 1,000 rows at a time, and the true total beside them.
  const answer = (res: { data: unknown[] | null; error: unknown }) => {
    let [from, to] = [0, 999];
    const q: Record<string, unknown> = {
      range: (a: number, b: number) => {
        [from, to] = [a, Math.min(b, a + 999)];
        return q;
      },
      then: (f: (v: unknown) => unknown) =>
        Promise.resolve({ ...res, data: res.data?.slice(from, to + 1) ?? null, count: res.data?.length ?? null }).then(f),
    };
    for (const k of ['from', 'select', 'eq', 'is', 'in', 'order']) q[k] = () => q;
    return q as never;
  };
  const failed = () => answer({ data: null, error: { message: 'no' } });
  const seen = () => answer({ data: [{ guest_id: 'g' }], error: null });
  const all = () => answer({ data: [{ guest_id: 'g', qr_token: 'c' }, { guest_id: 'h', qr_token: 'd' }], error: null });
  const ask = (session: never, server: never) => {
    serverReads = server;
    return readGuestCodes(session, 'e');
  };
  assert.equal(await ask(failed(), all()), null);
  assert.equal(await ask(seen(), failed()), null);
  assert.deepEqual([...(await ask(seen(), all()))!], [['g', 'c']], 'only for guests the reader sees');
  assert.deepEqual([...(await ask(answer({ data: [], error: null }), all()))!], []);
  // The 1,001st guest has a code too.
  const many = Array.from({ length: 1001 }, (_, i) => ({ guest_id: `g${i}`, qr_token: `c${i}` }));
  const codes = await ask(answer({ data: many, error: null }), answer({ data: many, error: null }));
  assert.equal(codes?.size, 1001);
  assert.equal(codes?.get('g1000'), 'c1000');
});
